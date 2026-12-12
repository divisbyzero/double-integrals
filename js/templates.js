// Bank of region templates.
//
// Each template's generate(rng) returns a problem:
// {
//   statement: 'the region bounded by $y = x^2$ and $y = x + 2$',   (KaTeX in $…$)
//   curves:  boundary curves for drawing and hints
//            {kind:'y', s:'x^2', tex:'y = x^2'}     y = f(x)
//            {kind:'x', s:'y^2', tex:'x = y^2'}     x = g(y)
//            {kind:'circle', r, tex}
//            {kind:'seg', p:[x,y], q:[x,y]}         a polygon edge
//   points:  [{x, y, label}]   corners / intersection points (label is plain text)
//   pointsGiven: whether the statement already gives the points (e.g. vertices)
//   orders: { dydx: {a, b, lo, hi} | null, dxdy: {a, b, lo, hi} | null }
//            each limit is {s: math.js string, tex: LaTeX}; null = would need splitting
//            self: 'y = x^2' marks an order whose strips start and end on that same curve
//            (it works only because the curve can be solved for the other variable on each side)
// }
//
// To add a template, add an object {id, name, generate} to TEMPLATES.

// ---------- small helpers ----------

const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};

class Q {
  constructor(n, d = 1) {
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = n / g;
    this.d = d / g;
  }
  get isZero() { return this.n === 0; }
  get value() { return this.n / this.d; }
}
const q = (n, d = 1) => new Q(n, d);

const qTex = (r) =>
  r.d === 1 ? String(r.n) : `${r.n < 0 ? '-' : ''}\\tfrac{${Math.abs(r.n)}}{${r.d}}`;
const qS = (r) => (r.d === 1 ? `(${r.n})` : `(${r.n}/${r.d})`);
const um = (n) => (n < 0 ? '−' + Math.abs(n) : String(n)); // unicode minus for SVG labels

const L = (s, tex) => ({ s, tex });
const N = (n) => L(String(n), String(n));

// m*v + c as a limit (m, c rationals)
function lin(m, c, v) {
  const s = `${qS(m)}*${v} + ${qS(c)}`;
  // terms with their sign separated: {neg, tex, text}
  const vTerm = (r) => {
    const n = Math.abs(r.n);
    const tex = n === 1 && r.d === 1 ? v : r.d === 1 ? `${n}${v}` : `\\tfrac{${n}}{${r.d}}${v}`;
    const text = r.d === 1 ? (n === 1 ? v : `${n}${v}`) : `${n === 1 ? '' : n}${v}/${r.d}`;
    return { neg: r.n < 0, tex, text };
  };
  const cTerm = (r) => {
    const n = Math.abs(r.n);
    return { neg: r.n < 0, tex: qTex(q(n, r.d)), text: r.d === 1 ? `${n}` : `${n}/${r.d}` };
  };
  const terms = [];
  if (!m.isZero) terms.push(vTerm(m));
  if (!c.isZero || terms.length === 0) terms.push(cTerm(c));
  // write "2 - y" rather than "-y + 2"
  if (terms.length === 2 && terms[0].neg && !terms[1].neg) terms.reverse();
  const join = (key) =>
    terms.map((t, i) => (i === 0 ? (t.neg ? '-' : '') : t.neg ? ' - ' : ' + ') + t[key]).join('');
  return { s, tex: join('tex'), text: join('text') };
}

const yc = (s, tex) => ({ kind: 'y', s, tex });
const xc = (s, tex) => ({ kind: 'x', s, tex });
const pt = (x, y, label) => ({ x, y, label: label || `(${um(x)}, ${um(y)})` });

// why: for an order that is null, why it is unavailable. Default {kind:'split'}.
// {kind:'inverse', tex:'y = x^3 + x'} means the curve can't be solved for the other variable.
const problem = ({ statement, curves, points, pointsGiven = false, dydx = null, dxdy = null, why = {} }) => ({
  statement,
  curves,
  points,
  pointsGiven,
  orders: { dydx, dxdy },
  why,
});

const inverse = (tex) => ({ kind: 'inverse', tex });

// ---------- transposing a problem (swap the roles of x and y) ----------

// swap the variables x and y in a math.js or LaTeX string, leaving \commands alone
const swapXY = (str) =>
  str.replace(/\\[A-Za-z]+|[A-Za-z]+/g, (w) => (w === 'x' ? 'y' : w === 'y' ? 'x' : w));
const swapLimit = (l) => {
  const out = { s: swapXY(l.s), tex: swapXY(l.tex) };
  if (l.text) out.text = swapXY(l.text);
  return out;
};
const swapDesc = (d) => {
  if (!d) return d;
  const out = { a: d.a, b: d.b, lo: swapLimit(d.lo), hi: swapLimit(d.hi) };
  if (d.self) out.self = swapXY(d.self);
  return out;
};
const swapWhy = (w) => w && (w.kind === 'inverse' ? inverse(swapXY(w.tex)) : w);

export function transposeProblem(p) {
  return {
    statement: swapXY(p.statement),
    curves: p.curves.map((c) =>
      c.kind === 'seg'
        ? { kind: 'seg', p: [c.p[1], c.p[0]], q: [c.q[1], c.q[0]] }
        : c.kind === 'circle'
          ? c
          : { kind: c.kind === 'y' ? 'x' : 'y', s: swapXY(c.s), tex: swapXY(c.tex) }
    ),
    points: p.points.map((q) => {
      const [A, B] = q.label.slice(1, -1).split(', ');
      return { x: q.y, y: q.x, label: `(${B}, ${A})` };
    }),
    pointsGiven: p.pointsGiven,
    orders: { dydx: swapDesc(p.orders.dxdy), dxdy: swapDesc(p.orders.dydx) },
    why: { dydx: swapWhy(p.why.dxdy), dxdy: swapWhy(p.why.dydx) },
  };
}

// ---------- polygons (triangles, quadrilaterals) ----------

function polygonProblem(V, noun) {
  let P = V.slice();
  let area2 = 0;
  for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i];
    const [x2, y2] = P[(i + 1) % P.length];
    area2 += x1 * y2 - x2 * y1;
  }
  if (area2 < 0) P.reverse(); // make counterclockwise
  const edges = P.map((p, i) => [p, P[(i + 1) % P.length]]);

  // Counterclockwise: bottom edges run left→right, top edges right→left,
  // right edges run upward, left edges downward.
  const lowers = edges.filter(([p, r]) => r[0] > p[0]);
  const uppers = edges.filter(([p, r]) => r[0] < p[0]);
  const rights = edges.filter(([p, r]) => r[1] > p[1]);
  const lefts = edges.filter(([p, r]) => r[1] < p[1]);

  const lineY = ([p, r]) => {
    const dx = r[0] - p[0];
    const dy = r[1] - p[1];
    return lin(q(dy, dx), q(p[1] * dx - dy * p[0], dx), 'x');
  };
  const lineX = ([p, r]) => {
    const dx = r[0] - p[0];
    const dy = r[1] - p[1];
    return lin(q(dx, dy), q(p[0] * dy - dx * p[1], dy), 'y');
  };

  const xs = P.map((p) => p[0]);
  const ys = P.map((p) => p[1]);
  const dydx =
    lowers.length === 1 && uppers.length === 1
      ? { a: N(Math.min(...xs)), b: N(Math.max(...xs)), lo: lineY(lowers[0]), hi: lineY(uppers[0]) }
      : null;
  const dxdy =
    rights.length === 1 && lefts.length === 1
      ? { a: N(Math.min(...ys)), b: N(Math.max(...ys)), lo: lineX(lefts[0]), hi: lineX(rights[0]) }
      : null;

  const vTex = P.map(([x, y]) => `$(${x}, ${y})$`);
  const list =
    vTex.length === 3
      ? `${vTex[0]}, ${vTex[1]}, and ${vTex[2]}`
      : `${vTex.slice(0, -1).join(', ')}, and ${vTex[vTex.length - 1]}`;
  return problem({
    statement: `the ${noun} with vertices ${list}` + (noun === 'quadrilateral' ? ' (in order around the boundary)' : ''),
    curves: edges.map(([p, r]) => ({ kind: 'seg', p, q: r })),
    points: P.map(([x, y]) => pt(x, y)),
    pointsGiven: true,
    dydx,
    dxdy,
  });
}

const transpose = (V) => V.map(([x, y]) => [y, x]);

function retry(gen) {
  for (let i = 0; i < 50; i++) {
    const p = gen();
    if (p && (p.orders.dydx || p.orders.dxdy)) return p;
  }
  throw new Error('could not generate a valid polygon');
}

// ---------- the templates ----------

export const TEMPLATES = [
  {
    id: 'parabola-line',
    name: 'Parabola and line',
    generate(r, forced) {
      const v = forced || r.pick(['general', 'general', 'origin', 'cap', 'cup']);
      if (v === 'general') {
        const r1 = r.int(-3, -1);
        let r2 = r.int(1, 3);
        if (r2 === -r1) r2 = r2 === 3 ? 2 : r2 + 1; // r1 = -r2 would make the line horizontal (then both orders work)
        const line = lin(q(r1 + r2), q(-r1 * r2), 'x');
        return problem({
          statement: `the region bounded by $y = x^2$ and $y = ${line.tex}$`,
          curves: [yc('x^2', 'y = x^2'), yc(line.s, `y = ${line.tex}`)],
          points: [pt(r1, r1 * r1), pt(r2, r2 * r2)],
          dydx: { a: N(r1), b: N(r2), lo: L('x^2', 'x^2'), hi: line },
        });
      }
      if (v === 'origin') {
        const k = r.int(1, 4);
        const line = lin(q(k), q(0), 'x');
        return problem({
          statement: `the region bounded by $y = x^2$ and $y = ${line.tex}$`,
          curves: [yc('x^2', 'y = x^2'), yc(line.s, `y = ${line.tex}`)],
          points: [pt(0, 0), pt(k, k * k)],
          dydx: { a: N(0), b: N(k), lo: L('x^2', 'x^2'), hi: line },
          dxdy: { a: N(0), b: N(k * k), lo: lin(q(1, k), q(0), 'y'), hi: L('sqrt(y)', '\\sqrt{y}') },
        });
      }
      if (v === 'cap') {
        const a = r.int(1, 3);
        const c = a * a;
        return problem({
          statement: `the region bounded by $y = ${c} - x^2$ and the $x$-axis`,
          curves: [yc(`${c} - x^2`, `y = ${c} - x^2`), yc('0', 'y = 0')],
          points: [pt(-a, 0), pt(a, 0), pt(0, c)],
          dydx: { a: N(-a), b: N(a), lo: N(0), hi: L(`${c} - x^2`, `${c} - x^2`) },
          dxdy: {
            a: N(0),
            b: N(c),
            lo: L(`-sqrt(${c} - y)`, `-\\sqrt{${c} - y}`),
            hi: L(`sqrt(${c} - y)`, `\\sqrt{${c} - y}`),
            self: `y = ${c} - x^2`,
          },
        });
      }
      // cup: y = x^2 and y = c
      const a = r.int(1, 3);
      const c = a * a;
      return problem({
        statement: `the region bounded by $y = x^2$ and $y = ${c}$`,
        curves: [yc('x^2', 'y = x^2'), yc(String(c), `y = ${c}`)],
        points: [pt(-a, c), pt(a, c)],
        dydx: { a: N(-a), b: N(a), lo: L('x^2', 'x^2'), hi: N(c) },
        dxdy: { a: N(0), b: N(c), lo: L('-sqrt(y)', '-\\sqrt{y}'), hi: L('sqrt(y)', '\\sqrt{y}'), self: 'y = x^2' },
      });
    },
  },

  {
    id: 'sideways-parabola',
    name: 'Sideways parabola',
    generate(r) {
      const v = r.pick(['general', 'general', 'origin', 'cap']);
      if (v === 'general') {
        const r1 = r.int(-3, -1);
        let r2 = r.int(1, 3);
        if (r2 === -r1) r2 = r2 === 3 ? 2 : r2 + 1; // r1 = -r2 would make the line horizontal (then both orders work)
        const line = lin(q(r1 + r2), q(-r1 * r2), 'y');
        return problem({
          statement: `the region bounded by $x = y^2$ and $x = ${line.tex}$`,
          curves: [xc('y^2', 'x = y^2'), xc(line.s, `x = ${line.tex}`)],
          points: [pt(r1 * r1, r1), pt(r2 * r2, r2)],
          dxdy: { a: N(r1), b: N(r2), lo: L('y^2', 'y^2'), hi: line },
        });
      }
      if (v === 'origin') {
        const k = r.int(1, 3);
        const line = lin(q(k), q(0), 'y');
        return problem({
          statement: `the region bounded by $x = y^2$ and $x = ${line.tex}$`,
          curves: [xc('y^2', 'x = y^2'), xc(line.s, `x = ${line.tex}`)],
          points: [pt(0, 0), pt(k * k, k)],
          dxdy: { a: N(0), b: N(k), lo: L('y^2', 'y^2'), hi: line },
          dydx: { a: N(0), b: N(k * k), lo: lin(q(1, k), q(0), 'x'), hi: L('sqrt(x)', '\\sqrt{x}') },
        });
      }
      const a = r.int(1, 3);
      const c = a * a;
      return problem({
        statement: `the region bounded by $x = ${c} - y^2$ and the $y$-axis`,
        curves: [xc(`${c} - y^2`, `x = ${c} - y^2`), xc('0', 'x = 0')],
        points: [pt(0, -a), pt(0, a), pt(c, 0)],
        dxdy: { a: N(-a), b: N(a), lo: N(0), hi: L(`${c} - y^2`, `${c} - y^2`) },
        dydx: {
          a: N(0),
          b: N(c),
          lo: L(`-sqrt(${c} - x)`, `-\\sqrt{${c} - x}`),
          hi: L(`sqrt(${c} - x)`, `\\sqrt{${c} - x}`),
          self: `x = ${c} - y^2`,
        },
      });
    },
  },

  {
    id: 'sqrt',
    name: 'Square-root curve',
    generate(r) {
      const v = r.pick(['under', 'over', 'line']);
      const a = r.int(1, 3);
      const n = a * a;
      if (v === 'under') {
        return problem({
          statement: `the region bounded by $y = \\sqrt{x}$, the $x$-axis, and $x = ${n}$`,
          curves: [yc('sqrt(x)', 'y = \\sqrt{x}'), yc('0', 'y = 0'), xc(String(n), `x = ${n}`)],
          points: [pt(0, 0), pt(n, 0), pt(n, a)],
          dydx: { a: N(0), b: N(n), lo: N(0), hi: L('sqrt(x)', '\\sqrt{x}') },
          dxdy: { a: N(0), b: N(a), lo: L('y^2', 'y^2'), hi: N(n) },
        });
      }
      if (v === 'over') {
        return problem({
          statement: `the region bounded by $y = \\sqrt{x}$, $y = ${a}$, and the $y$-axis`,
          curves: [yc('sqrt(x)', 'y = \\sqrt{x}'), yc(String(a), `y = ${a}`), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(0, a), pt(n, a)],
          dydx: { a: N(0), b: N(n), lo: L('sqrt(x)', '\\sqrt{x}'), hi: N(a) },
          dxdy: { a: N(0), b: N(a), lo: N(0), hi: L('y^2', 'y^2') },
        });
      }
      const line = lin(q(1, a), q(0), 'x');
      return problem({
        statement: `the region bounded by $y = \\sqrt{x}$ and $y = ${line.tex}$`,
        curves: [yc('sqrt(x)', 'y = \\sqrt{x}'), yc(line.s, `y = ${line.tex}`)],
        points: [pt(0, 0), pt(n, a)],
        dydx: { a: N(0), b: N(n), lo: line, hi: L('sqrt(x)', '\\sqrt{x}') },
        dxdy: { a: N(0), b: N(a), lo: L('y^2', 'y^2'), hi: lin(q(a), q(0), 'y') },
      });
    },
  },

  {
    id: 'two-parabolas',
    name: 'Two parabolas',
    generate(r, forced) {
      const v = forced || r.pick(['pair', 'lens']);
      if (v === 'pair') {
        const a = r.int(1, 3);
        const fx = a === 1 ? 'x^2' : `\\frac{x^2}{${a}}`;
        const fy = a === 1 ? 'y^2' : `\\frac{y^2}{${a}}`;
        const sx = a === 1 ? '\\sqrt{x}' : `\\sqrt{${a}x}`;
        const sy = a === 1 ? '\\sqrt{y}' : `\\sqrt{${a}y}`;
        return problem({
          statement: `the region bounded by $y = ${fx}$ and $x = ${fy}$`,
          curves: [yc(`x^2/${a}`, `y = ${fx}`), xc(`y^2/${a}`, `x = ${fy}`)],
          points: [pt(0, 0), pt(a, a)],
          dydx: { a: N(0), b: N(a), lo: L(`x^2/${a}`, fx), hi: L(`sqrt(${a}*x)`, sx) },
          dxdy: { a: N(0), b: N(a), lo: L(`y^2/${a}`, fy), hi: L(`sqrt(${a}*y)`, sy) },
        });
      }
      const c = r.int(1, 2);
      const k = 2 * c * c;
      return problem({
        statement: `the region bounded by $y = x^2$ and $y = ${k} - x^2$`,
        curves: [yc('x^2', 'y = x^2'), yc(`${k} - x^2`, `y = ${k} - x^2`)],
        points: [pt(-c, c * c), pt(c, c * c)],
        dydx: { a: N(-c), b: N(c), lo: L('x^2', 'x^2'), hi: L(`${k} - x^2`, `${k} - x^2`) },
      });
    },
  },

  {
    id: 'circle',
    name: 'Part of a disk',
    generate(r) {
      const v = r.pick(['quarter', 'upper', 'lower', 'right', 'segment']);
      const a = r.int(1, 4);
      const R = a * a;
      const circle = { kind: 'circle', r: a, tex: `x^2 + y^2 = ${R}` };
      const sx = L(`sqrt(${R} - x^2)`, `\\sqrt{${R} - x^2}`);
      const sy = L(`sqrt(${R} - y^2)`, `\\sqrt{${R} - y^2}`);
      const nsx = L(`-sqrt(${R} - x^2)`, `-\\sqrt{${R} - x^2}`);
      const nsy = L(`-sqrt(${R} - y^2)`, `-\\sqrt{${R} - y^2}`);
      const disk = `the part of the disk $x^2 + y^2 \\le ${R}$`;
      if (v === 'quarter') {
        return problem({
          statement: `${disk} in the first quadrant`,
          curves: [circle, yc('0', 'y = 0'), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(a, 0), pt(0, a)],
          dydx: { a: N(0), b: N(a), lo: N(0), hi: sx },
          dxdy: { a: N(0), b: N(a), lo: N(0), hi: sy },
        });
      }
      if (v === 'upper') {
        return problem({
          statement: `${disk} with $y \\ge 0$`,
          curves: [circle, yc('0', 'y = 0')],
          points: [pt(-a, 0), pt(a, 0)],
          dydx: { a: N(-a), b: N(a), lo: N(0), hi: sx },
          dxdy: { a: N(0), b: N(a), lo: nsy, hi: sy },
        });
      }
      if (v === 'lower') {
        return problem({
          statement: `${disk} with $y \\le 0$`,
          curves: [circle, yc('0', 'y = 0')],
          points: [pt(-a, 0), pt(a, 0)],
          dydx: { a: N(-a), b: N(a), lo: nsx, hi: N(0) },
          dxdy: { a: N(-a), b: N(0), lo: nsy, hi: sy },
        });
      }
      if (v === 'right') {
        return problem({
          statement: `${disk} with $x \\ge 0$`,
          curves: [circle, xc('0', 'x = 0')],
          points: [pt(0, -a), pt(0, a)],
          dydx: { a: N(0), b: N(a), lo: nsx, hi: sx },
          dxdy: { a: N(-a), b: N(a), lo: N(0), hi: sy },
        });
      }
      return problem({
        statement: `the region inside the circle $x^2 + y^2 = ${R}$ and above the line $x + y = ${a}$`,
        curves: [circle, yc(`${a} - x`, `x + y = ${a}`)],
        points: [pt(a, 0), pt(0, a)],
        dydx: { a: N(0), b: N(a), lo: L(`${a} - x`, `${a} - x`), hi: sx },
        dxdy: { a: N(0), b: N(a), lo: L(`${a} - y`, `${a} - y`), hi: sy },
      });
    },
  },

  {
    id: 'exp-log',
    name: 'Exponential and log',
    generate(r, forced) {
      const v = forced || r.pick(['exp-top', 'log-under', 'exp-under', 'log-left', 'exp-pair']);
      if (v === 'exp-pair') {
        const n = r.int(1, 2);
        const en = n === 1 ? 'e' : 'e²';
        const enm = n === 1 ? '1/e' : 'e⁻²';
        return problem({
          statement: `the region bounded by $y = e^x$, $y = e^{-x}$, and $x = ${n}$`,
          curves: [yc('exp(x)', 'y = e^x'), yc('exp(-x)', 'y = e^{-x}'), xc(String(n), `x = ${n}`)],
          points: [pt(0, 1), pt(n, Math.exp(n), `(${n}, ${en})`), pt(n, Math.exp(-n), `(${n}, ${enm})`)],
          dydx: { a: N(0), b: N(n), lo: L('exp(-x)', 'e^{-x}'), hi: L('exp(x)', 'e^x') },
        });
      }
      if (v === 'exp-top') {
        const n = r.int(2, 6);
        return problem({
          statement: `the region bounded by $y = e^x$, $y = ${n}$, and the $y$-axis`,
          curves: [yc('exp(x)', 'y = e^x'), yc(String(n), `y = ${n}`), xc('0', 'x = 0')],
          points: [pt(0, 1), pt(0, n), pt(Math.log(n), n, `(ln ${n}, ${n})`)],
          dydx: { a: N(0), b: L(`log(${n})`, `\\ln ${n}`), lo: L('exp(x)', 'e^x'), hi: N(n) },
          dxdy: { a: N(1), b: N(n), lo: N(0), hi: L('log(y)', '\\ln y') },
        });
      }
      if (v === 'log-under') {
        const n = r.int(2, 6);
        return problem({
          statement: `the region bounded by $y = \\ln x$, the $x$-axis, and $x = ${n}$`,
          curves: [yc('log(x)', 'y = \\ln x'), yc('0', 'y = 0'), xc(String(n), `x = ${n}`)],
          points: [pt(1, 0), pt(n, 0), pt(n, Math.log(n), `(${n}, ln ${n})`)],
          dydx: { a: N(1), b: N(n), lo: N(0), hi: L('log(x)', '\\ln x') },
          dxdy: { a: N(0), b: L(`log(${n})`, `\\ln ${n}`), lo: L('exp(y)', 'e^y'), hi: N(n) },
        });
      }
      if (v === 'exp-under') {
        const k = r.int(1, 2);
        const ek = k === 1 ? 'e' : `e^{${k}}`;
        return problem({
          statement: `the region bounded by $y = e^x$, $y = 1$, and $x = ${k}$`,
          curves: [yc('exp(x)', 'y = e^x'), yc('1', 'y = 1'), xc(String(k), `x = ${k}`)],
          points: [pt(0, 1), pt(k, 1), pt(k, Math.exp(k), k === 1 ? '(1, e)' : `(${k}, e²)`)],
          dydx: { a: N(0), b: N(k), lo: N(1), hi: L('exp(x)', 'e^x') },
          dxdy: { a: N(1), b: L(`exp(${k})`, ek), lo: L('log(y)', '\\ln y'), hi: N(k) },
        });
      }
      const k = r.int(1, 2);
      return problem({
        statement: `the region bounded by $y = \\ln x$, $y = ${k}$, and the coordinate axes`,
        curves: [yc('log(x)', 'y = \\ln x'), yc(String(k), `y = ${k}`), yc('0', 'y = 0'), xc('0', 'x = 0')],
        points: [pt(0, 0), pt(1, 0), pt(0, k), pt(Math.exp(k), k, k === 1 ? '(e, 1)' : `(e², ${k})`)],
        dxdy: { a: N(0), b: N(k), lo: N(0), hi: L('exp(y)', 'e^y') },
      });
    },
  },

  {
    id: 'trig',
    name: 'Trig curves',
    generate(r, forced) {
      const v = forced || r.pick(['sin-arch', 'cos-quarter', 'sin-top', 'tan-top', 'sin-cos-lens', 'shifted', 'sin-cos-axis']);
      const r22 = '√2/2';
      if (v === 'sin-cos-lens') {
        return problem({
          statement: 'the region enclosed by $y = \\sin x$ and $y = \\cos x$ for $\\frac{\\pi}{4} \\le x \\le \\frac{5\\pi}{4}$',
          curves: [yc('sin(x)', 'y = \\sin x'), yc('cos(x)', 'y = \\cos x')],
          points: [pt(Math.PI / 4, Math.SQRT1_2, `(π/4, ${r22})`), pt((5 * Math.PI) / 4, -Math.SQRT1_2, `(5π/4, −${r22})`)],
          dydx: {
            a: L('pi/4', '\\frac{\\pi}{4}'),
            b: L('5*pi/4', '\\frac{5\\pi}{4}'),
            lo: L('cos(x)', '\\cos x'),
            hi: L('sin(x)', '\\sin x'),
          },
        });
      }
      if (v === 'sin-cos-axis') {
        return problem({
          statement: 'the region bounded by $y = \\sin x$, $y = \\cos x$, and the $y$-axis',
          curves: [yc('sin(x)', 'y = \\sin x'), yc('cos(x)', 'y = \\cos x'), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(0, 1), pt(Math.PI / 4, Math.SQRT1_2, `(π/4, ${r22})`)],
          dydx: { a: N(0), b: L('pi/4', '\\frac{\\pi}{4}'), lo: L('sin(x)', '\\sin x'), hi: L('cos(x)', '\\cos x') },
        });
      }
      if (v === 'shifted') {
        // y = k + sin x or y = 2 + cos x over [0, π]: horizontal strips change boundaries partway up
        const useSin = r.next() < 0.5;
        const k = useSin ? r.int(1, 2) : 2;
        const fn = useSin ? 'sin' : 'cos';
        const f = L(`${k} + ${fn}(x)`, `${k} + \\${fn} x`);
        const top = useSin ? [k, k] : [k + 1, k - 1];
        return problem({
          statement: `the region between $y = ${f.tex}$ and the $x$-axis, for $0 \\le x \\le \\pi$`,
          curves: [yc(f.s, `y = ${f.tex}`), yc('0', 'y = 0'), xc('0', 'x = 0'), xc('pi', 'x = \\pi')],
          points: [pt(0, 0), pt(Math.PI, 0, '(π, 0)'), pt(0, top[0]), pt(Math.PI, top[1], `(π, ${top[1]})`)],
          dydx: { a: N(0), b: L('pi', '\\pi'), lo: N(0), hi: f },
        });
      }
      if (v === 'sin-arch') {
        return problem({
          statement: 'the region under $y = \\sin x$ and above the $x$-axis, for $0 \\le x \\le \\pi$',
          curves: [yc('sin(x)', 'y = \\sin x'), yc('0', 'y = 0')],
          points: [pt(0, 0), pt(Math.PI, 0, '(π, 0)'), pt(Math.PI / 2, 1, '(π/2, 1)')],
          dydx: { a: N(0), b: L('pi', '\\pi'), lo: N(0), hi: L('sin(x)', '\\sin x') },
          dxdy: {
            a: N(0),
            b: N(1),
            lo: L('asin(y)', '\\arcsin y'),
            hi: L('pi - asin(y)', '\\pi - \\arcsin y'),
            self: 'y = \\sin x',
          },
        });
      }
      if (v === 'cos-quarter') {
        return problem({
          statement: 'the region in the first quadrant bounded by $y = \\cos x$ and the coordinate axes',
          curves: [yc('cos(x)', 'y = \\cos x'), yc('0', 'y = 0'), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(0, 1), pt(Math.PI / 2, 0, '(π/2, 0)')],
          dydx: { a: N(0), b: L('pi/2', '\\frac{\\pi}{2}'), lo: N(0), hi: L('cos(x)', '\\cos x') },
          dxdy: { a: N(0), b: N(1), lo: N(0), hi: L('acos(y)', '\\arccos y') },
        });
      }
      if (v === 'sin-top') {
        return problem({
          statement: 'the region bounded by $y = \\sin x$, $y = 1$, and the $y$-axis',
          curves: [yc('sin(x)', 'y = \\sin x'), yc('1', 'y = 1'), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(0, 1), pt(Math.PI / 2, 1, '(π/2, 1)')],
          dydx: { a: N(0), b: L('pi/2', '\\frac{\\pi}{2}'), lo: L('sin(x)', '\\sin x'), hi: N(1) },
          dxdy: { a: N(0), b: N(1), lo: N(0), hi: L('asin(y)', '\\arcsin y') },
        });
      }
      return problem({
        statement: 'the region bounded by $y = \\tan x$, $y = 1$, and the $y$-axis',
        curves: [yc('tan(x)', 'y = \\tan x'), yc('1', 'y = 1'), xc('0', 'x = 0')],
        points: [pt(0, 0), pt(0, 1), pt(Math.PI / 4, 1, '(π/4, 1)')],
        dydx: { a: N(0), b: L('pi/4', '\\frac{\\pi}{4}'), lo: L('tan(x)', '\\tan x'), hi: N(1) },
        dxdy: { a: N(0), b: N(1), lo: N(0), hi: L('atan(y)', '\\arctan y') },
      });
    },
  },

  {
    id: 'cubic',
    name: 'Cubic curve',
    generate(r, forced) {
      const v = forced || r.pick(['line', 'top', 'under', 'hump', 'monotone', 'cubic-line']);
      if (v === 'hump') {
        // the hump of a cubic between two roots: horizontal strips would need the cubic solved for x
        const a = r.int(2, 3);
        const A = a * a;
        const left = r.next() < 0.5;
        const f = left ? L(`x^3 - ${A}*x`, `x^3 - ${A}x`) : L(`${A}*x - x^3`, `${A}x - x^3`);
        return problem({
          statement: `the region enclosed by $y = ${f.tex}$ and the $x$-axis, for ${left ? `$-${a} \\le x \\le 0$` : `$0 \\le x \\le ${a}$`}`,
          curves: [yc(f.s, `y = ${f.tex}`), yc('0', 'y = 0')],
          points: left ? [pt(-a, 0), pt(0, 0)] : [pt(0, 0), pt(a, 0)],
          dydx: { a: N(left ? -a : 0), b: N(left ? 0 : a), lo: N(0), hi: f },
          why: { dxdy: inverse(`y = ${f.tex}`) },
        });
      }
      if (v === 'monotone') {
        // increasing, but x^3 + kx = y has no nice solution for x
        const k = r.int(1, 2);
        const c = r.int(1, 2);
        const f = L(`x^3 + ${k}*x`, `x^3 + ${k === 1 ? '' : k}x`);
        const top = c ** 3 + k * c;
        return problem({
          statement: `the region bounded by $y = ${f.tex}$, the $x$-axis, and $x = ${c}$`,
          curves: [yc(f.s, `y = ${f.tex}`), yc('0', 'y = 0'), xc(String(c), `x = ${c}`)],
          points: [pt(0, 0), pt(c, 0), pt(c, top)],
          dydx: { a: N(0), b: N(c), lo: N(0), hi: f },
          why: { dxdy: inverse(`y = ${f.tex}`) },
        });
      }
      if (v === 'cubic-line') {
        // y = x^3 - kx and y = mx meet at x = 0 and x = 2 when k + m = 4
        const k = r.int(1, 3);
        const m = 4 - k;
        const f = L(`x^3 - ${k}*x`, `x^3 - ${k === 1 ? '' : k}x`);
        const line = lin(q(m), q(0), 'x');
        return problem({
          statement: `the region bounded by $y = ${f.tex}$ and $y = ${line.tex}$, for $x \\ge 0$`,
          curves: [yc(f.s, `y = ${f.tex}`), yc(line.s, `y = ${line.tex}`)],
          points: [pt(0, 0), pt(2, 2 * m)],
          dydx: { a: N(0), b: N(2), lo: f, hi: line },
          why: { dxdy: inverse(`y = ${f.tex}`) },
        });
      }
      if (v === 'line') {
        const a = r.int(1, 2);
        const f = a === 1 ? 'x^3' : `\\frac{x^3}{${a * a}}`;
        return problem({
          statement: `the region in the first quadrant bounded by $y = ${f}$ and $y = x$`,
          curves: [yc(`x^3/${a * a}`, `y = ${f}`), yc('x', 'y = x')],
          points: [pt(0, 0), pt(a, a)],
          dydx: { a: N(0), b: N(a), lo: L(`x^3/${a * a}`, f), hi: L('x', 'x') },
          dxdy: {
            a: N(0),
            b: N(a),
            lo: L('y', 'y'),
            hi: a === 1 ? L('cbrt(y)', '\\sqrt[3]{y}') : L(`cbrt(${a * a}*y)`, `\\sqrt[3]{${a * a}y}`),
          },
        });
      }
      const c = r.int(1, 2);
      const c3 = c ** 3;
      if (v === 'top') {
        return problem({
          statement: `the region bounded by $y = x^3$, $y = ${c3}$, and the $y$-axis`,
          curves: [yc('x^3', 'y = x^3'), yc(String(c3), `y = ${c3}`), xc('0', 'x = 0')],
          points: [pt(0, 0), pt(0, c3), pt(c, c3)],
          dydx: { a: N(0), b: N(c), lo: L('x^3', 'x^3'), hi: N(c3) },
          dxdy: { a: N(0), b: N(c3), lo: N(0), hi: L('cbrt(y)', '\\sqrt[3]{y}') },
        });
      }
      return problem({
        statement: `the region bounded by $y = x^3$, the $x$-axis, and $x = ${c}$`,
        curves: [yc('x^3', 'y = x^3'), yc('0', 'y = 0'), xc(String(c), `x = ${c}`)],
        points: [pt(0, 0), pt(c, 0), pt(c, c3)],
        dydx: { a: N(0), b: N(c), lo: N(0), hi: L('x^3', 'x^3') },
        dxdy: { a: N(0), b: N(c3), lo: L('cbrt(y)', '\\sqrt[3]{y}'), hi: N(c) },
      });
    },
  },

  {
    id: 'triangle',
    name: 'Triangle (vertices given)',
    generate(r) {
      const v = r.pick(['right', 'vertical', 'horizontal']);
      return retry(() => {
        if (v === 'right') {
          const p = r.int(0, 2);
          const s = r.int(0, 2);
          const w = r.sign() * r.int(2, 4);
          const h = r.sign() * r.int(2, 4);
          return polygonProblem([[p, s], [p + w, s], [p, s + h]], 'triangle');
        }
        const x0 = r.int(0, 2);
        const ya = r.int(-1, 1);
        const yb = ya + r.int(2, 4);
        const x3 = x0 + r.sign() * r.int(2, 4);
        let y3;
        do y3 = r.int(ya - 2, yb + 2);
        while (y3 === ya || y3 === yb);
        const V = [[x0, ya], [x0, yb], [x3, y3]];
        return polygonProblem(v === 'vertical' ? V : transpose(V), 'triangle');
      });
    },
  },

  {
    id: 'quadrilateral',
    name: 'Quadrilateral (vertices given)',
    generate(r) {
      const v = r.pick(['vertical', 'horizontal']);
      return retry(() => {
        const x1 = r.int(0, 1);
        const x2 = x1 + r.int(2, 4);
        const y1lo = r.int(0, 2);
        const y2lo = r.int(0, 2);
        const y1hi = y1lo + r.int(2, 4);
        const y2hi = y2lo + r.int(1, 4);
        if (y1lo === y2lo && y1hi === y2hi) return null; // a rectangle: too easy
        const V = [[x1, y1lo], [x2, y2lo], [x2, y2hi], [x1, y1hi]];
        return polygonProblem(v === 'vertical' ? V : transpose(V), 'quadrilateral');
      });
    },
  },

  {
    id: 'one-order',
    name: 'Mixed: only one order works',
    generate(r) {
      const [id, variant] = r.pick([
        ['parabola-line', 'general'],
        ['two-parabolas', 'lens'],
        ['exp-log', 'log-left'],
        ['exp-log', 'exp-pair'],
        ['cubic', 'hump'],
        ['cubic', 'monotone'],
        ['cubic', 'cubic-line'],
        ['trig', 'sin-cos-lens'],
        ['trig', 'shifted'],
        ['trig', 'sin-cos-axis'],
      ]);
      const p = TEMPLATES.find((T) => T.id === id).generate(r, variant);
      // half the time, turn it sideways so that only dx dy works
      return r.next() < 0.5 ? transposeProblem(p) : p;
    },
  },
];

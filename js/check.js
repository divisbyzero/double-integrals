// Check a student's iterated-integral setup against the true description.
//
// Since we don't use split integrals, a region described in a given order
// has exactly one set of limits (a, b, lo, hi) up to equivalent formulas.
// So we check outer limits numerically and inner limits pointwise at many
// sample values of the outer variable. Any algebraically equivalent answer
// passes (sqrt(y) vs y^(1/2), 2 - x vs -(x - 2), …).
import { parseExpr, evalCode, fn1, evalConst, close } from './mathenv.js';

export const ORDER_INFO = {
  dydx: { inner: 'y', outer: 'x', label: 'dy\\,dx', strips: 'vertical' },
  dxdy: { inner: 'x', outer: 'y', label: 'dx\\,dy', strips: 'horizontal' },
};

const FIELD_NAMES = {
  a: 'lower limit of the outer integral',
  b: 'upper limit of the outer integral',
  lo: 'lower limit of the inner integral',
  hi: 'upper limit of the inner integral',
};

// Why the given order can't be done as a single integral (HTML with $…$ math).
export function whyUnavailable(problem, order) {
  const { label, strips, inner } = ORDER_INFO[order];
  const why = problem.why && problem.why[order];
  if (why && why.kind === 'inverse') {
    return (
      `In the $${label}$ order you would need to solve $${why.tex}$ for $${inner}$, ` +
      `and there is no nice formula for that.`
    );
  }
  return (
    `In the $${label}$ order, the ${strips} strips don’t all start and end on the same two curves, ` +
    `so $R$ would have to be split into more than one integral.`
  );
}

// inputs: {a, b, lo, hi} strings. regionBox: bbox of the region (for hints).
// Returns {status: 'correct'|'incorrect'|'split'|'incomplete',
//          fields: {a,b,lo,hi: 'ok'|'bad'|'error'|undefined}, messages: [{kind, html}]}
export function checkSetup(problem, order, inputs, regionBox) {
  const { inner, outer } = ORDER_INFO[order];
  const truth = problem.orders[order];
  const fields = {};
  const messages = [];
  const msg = (kind, html) => messages.push({ kind, html });

  if (!truth) {
    const other = order === 'dydx' ? 'dxdy' : 'dydx';
    const isInverse = problem.why && problem.why[order] && problem.why[order].kind === 'inverse';
    msg(
      'warn',
      `${whyUnavailable(problem, order)} Try the $${ORDER_INFO[other].label}$ order instead.` +
        (isInverse ? '' : ' (Click <b>Show strips</b> to see why.)')
    );
    return { status: 'split', fields, messages };
  }

  // 1. Parse everything.
  const parsed = {};
  for (const k of ['a', 'b', 'lo', 'hi']) {
    const p = parseExpr(inputs[k]);
    parsed[k] = p;
    if (p.empty) {
      fields[k] = 'error';
    } else if (p.error) {
      fields[k] = 'error';
      msg('bad', `The ${FIELD_NAMES[k]}: ${p.error}`);
    }
  }
  if (['a', 'b', 'lo', 'hi'].some((k) => parsed[k].empty)) {
    msg('info', 'Fill in all four limits, then check again.');
  }
  // 2. Variables allowed in each place.
  for (const k of ['a', 'b']) {
    const p = parsed[k];
    if (p.vars && p.vars.size) {
      fields[k] = 'error';
      msg('bad', `The outer limits must be constants: the ${FIELD_NAMES[k]} contains $${[...p.vars].join(', ')}$.`);
    }
  }
  const wrongVar = ['lo', 'hi'].filter((k) => parsed[k].vars && parsed[k].vars.has(inner));
  for (const k of wrongVar) fields[k] = 'error';
  if (wrongVar.length) {
    msg('bad', `The inner integral is with respect to $${inner}$, so its limits can depend on $${outer}$ but not on $${inner}$.`);
  }
  if (Object.values(fields).includes('error')) {
    return { status: 'incomplete', fields, messages };
  }

  // 3. Outer limits.
  const A = evalCode(parsed.a.code);
  const B = evalCode(parsed.b.code);
  const TA = evalConst(truth.a.s);
  const TB = evalConst(truth.b.s);
  fields.a = close(A, TA) ? 'ok' : 'bad';
  fields.b = close(B, TB) ? 'ok' : 'bad';
  if (fields.a === 'bad' || fields.b === 'bad') {
    if (close(A, TB) && close(B, TA)) {
      msg('bad', 'Your outer limits are upside down: the lower limit should be the smaller value.');
    } else {
      const [olo, ohi] = order === 'dydx' ? [regionBox.ymin, regionBox.ymax] : [regionBox.xmin, regionBox.xmax];
      if (close(A, olo, 1e-4) && close(B, ohi, 1e-4)) {
        msg(
          'bad',
          `Your outer limits look like the range of $${inner}$-values in $R$. For $${ORDER_INFO[order].label}$, ` +
            `the outer limits give the range of $${outer}$.`
        );
      } else {
        msg('bad', `Check your outer limits: they should be the smallest and largest values of $${outer}$ in $R$.`);
      }
    }
  }

  // 4. Inner limits, compared pointwise.
  const tlo = fn1(truth.lo.s, outer);
  const thi = fn1(truth.hi.s, outer);
  const NS = 23;
  const ts = [];
  for (let i = 0; i < NS; i++) ts.push(TA + ((TB - TA) * (i + 0.5)) / NS);
  const slo = (t) => evalCode(parsed.lo.code, { [outer]: t });
  const shi = (t) => evalCode(parsed.hi.code, { [outer]: t });
  const matches = (f, g) => ts.every((t) => close(f(t), g(t), 1e-6));
  const undefinedAt = (f) => ts.find((t) => !Number.isFinite(f(t)));

  fields.lo = matches(slo, tlo) ? 'ok' : 'bad';
  fields.hi = matches(shi, thi) ? 'ok' : 'bad';

  if (fields.lo === 'bad' && fields.hi === 'bad' && matches(slo, thi) && matches(shi, tlo)) {
    msg('bad', 'Your inner limits are upside down: the lower limit should be the curve where each strip <i>enters</i> $R$.');
  } else {
    for (const k of ['lo', 'hi']) {
      if (fields[k] !== 'bad') continue;
      const f = k === 'lo' ? slo : shi;
      const t = undefinedAt(f);
      const which = k === 'lo' ? 'enters' : 'leaves';
      if (t !== undefined) {
        msg('bad', `The ${FIELD_NAMES[k]} is undefined at $${outer} = ${+t.toFixed(3)}$, which is inside the region.`);
      } else {
        msg('bad', `The ${FIELD_NAMES[k]} isn’t right. It should describe where each ${ORDER_INFO[order].strips} strip ${which} $R$.`);
      }
    }
  }

  const correct = ['a', 'b', 'lo', 'hi'].every((k) => fields[k] === 'ok');
  return { status: correct ? 'correct' : 'incorrect', fields, messages };
}

// Reverse-the-order activity: did the student keep the given integral's limits
// (in the same places) and only swap dy dx for dx dy?
export function keptOriginalLimits(problem, givenOrder, inputs) {
  const d = problem.orders[givenOrder];
  const { outer } = ORDER_INFO[givenOrder];
  const p = Object.fromEntries(['a', 'b', 'lo', 'hi'].map((k) => [k, parseExpr(inputs[k])]));
  if (Object.values(p).some((q) => !q.code)) return false;
  const A = evalConst(d.a.s);
  const B = evalConst(d.b.s);
  if (!close(evalCode(p.a.code), A) || !close(evalCode(p.b.code), B)) return false;
  const ts = [0.2, 0.45, 0.7].map((s) => A + (B - A) * s);
  return ['lo', 'hi'].every((k) => {
    const g = fn1(d[k].s, outer);
    return ts.every((t) => close(evalCode(p[k].code, { [outer]: t }), g(t)));
  });
}

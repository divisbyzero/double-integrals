// Activity 1: given a region, set up the iterated integral.
import { TEMPLATES } from './templates.js';
import { makeRng } from './rng.js';
import { parseExpr, plainText } from './mathenv.js';
import { regionPolygon } from './region.js';
import { RegionPlot, COLORS } from './plot.js';
import { checkSetup, ORDER_INFO, whyUnavailable } from './check.js';

const $ = (id) => document.getElementById(id);
const katex = globalThis.katex;

const tex = (s, display = false) => katex.renderToString(s, { throwOnError: false, displayMode: display });
const renderMath = (node) =>
  globalThis.renderMathInElement(node, {
    delimiters: [{ left: '$', right: '$', display: false }],
    throwOnError: false,
  });

const inputs = { a: $('in-a'), b: $('in-b'), lo: $('in-lo'), hi: $('in-hi') };

const state = {
  code: null,
  problem: null,
  poly: null,
  plot: null,
  solved: { dydx: false, dxdy: false },
  strips: false,
  anim: null,
  picking: false,
};

const order = () => document.querySelector('input[name=order]:checked').value;

// ---------- problem codes: "<template#>-<seed>" ----------

function generate(templateIndex, seed) {
  const T = TEMPLATES[templateIndex];
  return T.generate(makeRng(seed * 7919 + templateIndex * 104729 + 17));
}

function parseCode(str) {
  const m = /^#?(\d+)-(\d+)$/.exec((str || '').trim());
  if (!m) return null;
  const t = +m[1] - 1;
  if (t < 0 || t >= TEMPLATES.length) return null;
  return { t, seed: +m[2] };
}

function newCode() {
  const sel = +$('template-select').value;
  const t = sel >= 0 ? sel : Math.floor(Math.random() * TEMPLATES.length);
  let code;
  do code = `${t + 1}-${1000 + Math.floor(Math.random() * 9000)}`;
  while (code === state.code);
  return code;
}

// ---------- loading a problem ----------

function load(code) {
  const parsed = parseCode(code);
  if (!parsed) return load(newCode());
  state.code = code;
  state.problem = generate(parsed.t, parsed.seed);
  state.poly = regionPolygon(state.problem);
  state.solved = { dydx: false, dxdy: false };
  history.replaceState(null, '', '#' + code);
  $('problem-code').textContent = code;
  $('problem-code').href = '#' + code;

  $('statement').innerHTML =
    `Let $R$ be ${state.problem.statement}. ` +
    `Set up $\\iint_R f(x,y)\\,dA$ as an iterated integral.`;
  renderMath($('statement'));

  state.plot = new RegionPlot($('plot'), state.problem, state.poly);
  renderLegend();

  for (const k in inputs) {
    inputs[k].value = '';
    unreveal(k);
    inputs[k].classList.remove('ok', 'bad', 'error');
  }
  endPick();
  $('feedback').innerHTML = '';
  $('answer').hidden = true;
  $('answer-btn').textContent = 'Show answer';
  $('points-btn').hidden = state.problem.pointsGiven;
  $('points-btn').textContent = 'Show intersection points';
  stopStrips();
  updateOrderUI();
}

function curveName(c, html = true) {
  if (c.kind === 'seg') return `the edge from $(${c.p.join(', ')})$ to $(${c.q.join(', ')})$`;
  return html ? `$${c.tex}$` : c.tex;
}

function swatch(i) {
  return `<span class="swatch" style="background:${COLORS[i % COLORS.length]}"></span>`;
}

function renderLegend() {
  const { curves } = state.problem;
  const lg = $('legend');
  if (curves.every((c) => c.kind === 'seg')) {
    lg.innerHTML = '';
    return;
  }
  lg.innerHTML = curves
    .map((c, i) => `<span class="legend-item">${swatch(i)}${curveName(c)}</span>`)
    .join('');
  renderMath(lg);
}

// ---------- order + integral builder ----------

function updateOrderUI() {
  const o = order();
  $('integrand').innerHTML = tex(`f(x,y)\\,${ORDER_INFO[o].label}`);
  for (const k in inputs) {
    // a revealed limit belongs to the other order, so clear it
    if (inputs[k].classList.contains('revealed')) {
      inputs[k].value = '';
      unreveal(k);
    }
    inputs[k].classList.remove('ok', 'bad', 'error');
  }
  endPick();
  updatePreview();
  if (state.strips) startStrips();
}

function part(k) {
  const p = parseExpr(inputs[k].value);
  if (p.empty) return '\\square';
  if (p.error) return '\\color{#dc2626}{?}';
  return p.tex;
}

function updatePreview() {
  const o = order();
  $('preview').innerHTML = tex(
    `\\int_{${part('a')}}^{${part('b')}}\\!\\int_{${part('lo')}}^{${part('hi')}} f(x,y)\\,${ORDER_INFO[o].label}`,
    true
  );
}

// ---------- checking ----------

function check() {
  const o = order();
  const vals = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
  const res = checkSetup(state.problem, o, vals, state.plot.regionBox);
  for (const k in inputs) {
    inputs[k].classList.remove('ok', 'bad', 'error');
    if (res.fields[k] && !inputs[k].classList.contains('revealed')) inputs[k].classList.add(res.fields[k]);
  }
  const msgs = res.messages.slice();
  if (res.status === 'correct') {
    state.solved[o] = true;
    const other = o === 'dydx' ? 'dxdy' : 'dydx';
    let extra;
    if (!state.problem.orders[other]) {
      extra = `${whyUnavailable(state.problem, other)} So $${ORDER_INFO[o].label}$ is the right choice here.`;
    } else if (state.solved[other]) {
      extra = 'You’ve now set it up in both orders. Try a new problem!';
    } else {
      extra = `This region can also be described in the $${ORDER_INFO[other].label}$ order. Try it!`;
    }
    msgs.unshift({ kind: 'good', html: `<b>Correct!</b> ${extra}` });
  }
  $('feedback').innerHTML = msgs.map((m) => `<div class="msg ${m.kind}">${m.html}</div>`).join('');
  renderMath($('feedback'));
}

// ---------- revealing one limit ----------

function startPick() {
  const o = order();
  if (!state.problem.orders[o]) {
    // this order would need a split: say so, as Check does
    const res = checkSetup(state.problem, o, {}, state.plot.regionBox);
    $('feedback').innerHTML = res.messages.map((m) => `<div class="msg ${m.kind}">${m.html}</div>`).join('');
    renderMath($('feedback'));
    return;
  }
  state.picking = true;
  $('builder').classList.add('picking');
  $('pick-prompt').hidden = false;
  $('reveal-btn').textContent = 'Cancel';
}

function endPick() {
  state.picking = false;
  $('builder').classList.remove('picking');
  $('pick-prompt').hidden = true;
  $('reveal-btn').textContent = 'Show a limit';
}

function reveal(k) {
  const lim = state.problem.orders[order()][k];
  const el = inputs[k];
  el.value = lim.text ?? plainText(lim.s);
  el.classList.remove('ok', 'bad', 'error');
  el.classList.add('revealed');
  el.readOnly = true;
  el.title = 'This limit was revealed';
  endPick();
  updatePreview();
}

function unreveal(k) {
  inputs[k].classList.remove('revealed');
  inputs[k].readOnly = false;
  inputs[k].title = '';
}

// ---------- strips ----------

function stripOrient() {
  return order() === 'dydx' ? 'v' : 'h';
}

function setStripFromSlider() {
  const orient = stripOrient();
  const [lo, hi] = state.plot.stripRange(orient);
  const t = lo + ((hi - lo) * $('strip-slider').value) / 1000;
  const info = state.plot.setStrip(orient, t);
  if (!info) return;
  const v = orient === 'v' ? 'x' : 'y';
  const [enter, leave] = info.curves;
  const key = `${orient}${enter}-${leave}`;
  const cap = $('strip-caption');
  if (cap.dataset.key !== key) {
    const C = state.problem.curves;
    const dir = orient === 'v' ? ['bottom', 'top'] : ['left', 'right'];
    cap.innerHTML =
      `At <span class="tval"></span>, the strip enters $R$ at the ${dir[0]} through ${swatch(enter)}${curveName(C[enter])} ` +
      `and leaves at the ${dir[1]} through ${swatch(leave)}${curveName(C[leave])}.`;
    renderMath(cap);
    cap.dataset.key = key;
  }
  cap.querySelector('.tval').textContent = `${v} = ${t.toFixed(2)}`;
}

function startStrips() {
  state.strips = true;
  $('strip-controls').hidden = false;
  $('strip-btn').textContent = 'Hide strips';
  $('strip-caption').dataset.key = '';
  cancelAnimationFrame(state.anim);
  // sweep once across the region, then leave the slider for the student
  const t0 = performance.now();
  const dur = 2600;
  const stepFn = (now) => {
    const s = Math.min(1, (now - t0) / dur);
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * s);
    $('strip-slider').value = Math.round(eased * 1000 * 0.98 + 10);
    setStripFromSlider();
    if (s < 1) state.anim = requestAnimationFrame(stepFn);
    else {
      $('strip-slider').value = 500;
      setStripFromSlider();
    }
  };
  state.anim = requestAnimationFrame(stepFn);
}

function stopStrips() {
  state.strips = false;
  cancelAnimationFrame(state.anim);
  $('strip-controls').hidden = true;
  $('strip-btn').textContent = 'Show strips';
  if (state.plot) state.plot.clearStrip();
}

// ---------- answer ----------

function showAnswer() {
  const box = $('answer');
  if (!box.hidden) {
    box.hidden = true;
    $('answer-btn').textContent = 'Show answer';
    return;
  }
  const rows = ['dydx', 'dxdy'].map((o) => {
    const d = state.problem.orders[o];
    const label = `$${ORDER_INFO[o].label}$`;
    if (!d) {
      const why = state.problem.why && state.problem.why[o];
      const text =
        why && why.kind === 'inverse'
          ? `not practical: you would need to solve $${why.tex}$ for $${ORDER_INFO[o].inner}$.`
          : 'would require splitting $R$ into more than one integral.';
      return `<div class="answer-row"><span class="answer-label">${label}</span><span>${text}</span></div>`;
    }
    const integral = tex(
      `\\int_{${d.a.tex}}^{${d.b.tex}}\\!\\int_{${d.lo.tex}}^{${d.hi.tex}} f(x,y)\\,${ORDER_INFO[o].label}`,
      true
    );
    return `<div class="answer-row"><span class="answer-label">${label}</span>${integral}</div>`;
  });
  box.innerHTML = rows.join('');
  renderMath(box);
  box.hidden = false;
  $('answer-btn').textContent = 'Hide answer';
}

// ---------- wiring ----------

function init() {
  const sel = $('template-select');
  sel.innerHTML =
    `<option value="-1">Any type</option>` +
    TEMPLATES.map((T, i) => `<option value="${i}">${T.name}</option>`).join('');

  document.querySelectorAll('.tex[data-tex]').forEach((n) => {
    n.innerHTML = tex(n.dataset.tex);
  });

  for (const k in inputs) {
    inputs[k].addEventListener('input', () => {
      inputs[k].classList.remove('ok', 'bad', 'error');
      updatePreview();
    });
    inputs[k].addEventListener('keydown', (e) => {
      if (e.key === 'Enter') (state.picking ? reveal(k) : check());
      if (e.key === 'Escape') endPick();
    });
    inputs[k].addEventListener('mousedown', (e) => {
      if (!state.picking) return;
      e.preventDefault();
      reveal(k);
    });
  }
  document.querySelectorAll('input[name=order]').forEach((r) =>
    r.addEventListener('change', () => {
      $('feedback').innerHTML = '';
      updateOrderUI();
    })
  );
  $('new-btn').addEventListener('click', () => load(newCode()));
  sel.addEventListener('change', () => load(newCode()));
  $('check-btn').addEventListener('click', check);
  $('strip-btn').addEventListener('click', () => (state.strips ? stopStrips() : startStrips()));
  $('strip-slider').addEventListener('input', () => {
    cancelAnimationFrame(state.anim);
    setStripFromSlider();
  });
  $('points-btn').addEventListener('click', () => {
    const on = $('points-btn').textContent.startsWith('Show');
    state.plot.showPointLabels(on);
    $('points-btn').textContent = on ? 'Hide intersection points' : 'Show intersection points';
  });
  $('answer-btn').addEventListener('click', showAnswer);
  $('reveal-btn').addEventListener('click', () => (state.picking ? endPick() : startPick()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') endPick();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash.slice(1) !== state.code) load(location.hash.slice(1));
  });

  load(parseCode(location.hash) ? location.hash.slice(1) : newCode());
}

init();

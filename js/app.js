// Activity 1: given a region, set up the iterated integral.
// Activity 2: given an iterated integral, reverse the order of integration.
//
// Activity 1 has five modes (one button each):
//   dydx – a region that can be done dy dx; the student sets it up dy dx
//   dxdy – a region that can be done dx dy; the student sets it up dx dy
//   both – a region that can be done either way; the student sets up both
//   one  – exactly one order works; the student has to decide which
//   any  – any region; the student decides which order to use
// Activity 2 has three: start from dy dx, start from dx dy, or either (random).
// In the last three modes we never ask for an order whose strips run from a
// curve back to itself (e.g. x = ±sqrt(y) for y = x^2); in "any" mode such an
// answer is accepted, with a note explaining why it works.
import { TEMPLATES } from './templates.js';
import { makeRng } from './rng.js';
import { parseExpr, plainText } from './mathenv.js';
import { regionPolygon } from './region.js';
import { RegionPlot, COLORS } from './plot.js';
import { checkSetup, ORDER_INFO, whyUnavailable, keptOriginalLimits } from './check.js';
import { setMathInput, mathInputSaved, setLimit } from './mathinput.js';

const $ = (id) => document.getElementById(id);
const katex = globalThis.katex;

const tex = (s, display = false) => katex.renderToString(s, { throwOnError: false, displayMode: display });
const renderMath = (node) =>
  globalThis.renderMathInElement(node, {
    delimiters: [{ left: '$', right: '$', display: false }],
    throwOnError: false,
  });

const ORDERS = ['dydx', 'dxdy'];
const KEYS = ['a', 'b', 'lo', 'hi'];
const other = (o) => (o === 'dydx' ? 'dxdy' : 'dydx');
const L = (o) => `$${ORDER_INFO[o].label}$`;

const state = {
  mode: 'any',
  code: null,
  problem: null,
  poly: null,
  plot: null,
  solved: { dydx: false, dxdy: false },
  activity: 'setup', // 'setup' or 'reverse'
  given: null, // reverse: the order of the integral we show
  target: null, // reverse: the order the student writes
  strips: false,
  anim: null,
  picking: false,
  answerSeen: false, // already shown once for this problem: don't ask again
  answerAsked: false, // Show answer clicked once; waiting for the second click
};

// ---------- modes ----------

const usable = (p, o) => !!(p.orders[o] && !p.orders[o].self);

const SETUP = 'Set up $\\iint_R f(x,y)\\,dA$ as an iterated integral';
const bothUsable = (p) => usable(p, 'dydx') && usable(p, 'dxdy');
const MODES = {
  // Activity 1: set up the integral
  dydx: {
    activity: 'setup',
    accepts: (p) => usable(p, 'dydx'),
    task: `${SETUP} in the order $dy\\,dx$.`,
  },
  dxdy: {
    activity: 'setup',
    accepts: (p) => usable(p, 'dxdy'),
    task: `${SETUP} in the order $dx\\,dy$.`,
  },
  both: {
    activity: 'setup',
    accepts: bothUsable,
    task: `${SETUP} in <b>both</b> orders: once $dy\\,dx$ and once $dx\\,dy$.`,
  },
  one: {
    activity: 'setup',
    // exactly one order works, and it is not a curve-to-itself one
    accepts: (p) => usable(p, 'dydx') !== usable(p, 'dxdy') && !(p.orders.dydx && p.orders.dxdy),
    task: `Only one order of integration works for $R$. Decide which one, then s${SETUP.slice(1)}.`,
  },
  any: {
    activity: 'setup',
    accepts: () => true,
    task: `Decide which order of integration to use, then s${SETUP.slice(1)}.`,
  },

  // Activity 2: reverse the order of a given integral.
  // Only regions where both orders are single, natural integrals.
  'from-dydx': { activity: 'reverse', accepts: bothUsable, given: () => 'dydx' },
  'from-dxdy': { activity: 'reverse', accepts: bothUsable, given: () => 'dxdy' },
  reverse: { activity: 'reverse', accepts: bothUsable, given: (seed) => (seed % 2 ? 'dydx' : 'dxdy') },
};
const choosesOrder = (mode) => mode === 'any' || mode === 'one';

// ---------- problem codes: "<mode>-<template#>-<seed>" ----------

function generate(templateIndex, seed) {
  const T = TEMPLATES[templateIndex];
  return T.generate(makeRng(seed * 7919 + templateIndex * 104729 + 17));
}

function parseCode(str) {
  const m = /^#?(?:(any|one|dydx|dxdy|both|from-dydx|from-dxdy|reverse)-)?(\d+)-(\d+)$/.exec((str || '').trim());
  if (!m) return null;
  const t = +m[2] - 1;
  if (t < 0 || t >= TEMPLATES.length) return null;
  return { mode: m[1] || 'any', t, seed: +m[3] };
}

function newCode(mode) {
  for (let tries = 0; tries < 500; tries++) {
    const t = Math.floor(Math.random() * TEMPLATES.length);
    const seed = 1000 + Math.floor(Math.random() * 9000);
    const code = `${mode}-${t + 1}-${seed}`;
    if (code !== state.code && MODES[mode].accepts(generate(t, seed))) return code;
  }
  return `any-1-1000`;
}

// ---------- integral builders (one per order) ----------

const builders = {};

function makeBuilders() {
  const host = $('builders');
  for (const o of ORDERS) {
    const block = document.createElement('div');
    block.className = 'builder-block';
    block.dataset.order = o;
    const box = (k, label) =>
      `<input class="lim" data-key="${k}" autocomplete="off" spellcheck="false" aria-label="${label}">`;
    block.innerHTML = `
      <div class="builder">
        <div class="int">${box('b', 'Outer upper limit')}<span class="int-glyph">${tex('\\displaystyle\\int')}</span>${box('a', 'Outer lower limit')}</div>
        <div class="int">${box('hi', 'Inner upper limit')}<span class="int-glyph">${tex('\\displaystyle\\int')}</span>${box('lo', 'Inner lower limit')}</div>
        <span class="integrand">${tex(`f(x,y)\\,${ORDER_INFO[o].label}`)}</span>
      </div>
      <div class="preview-row"><span class="preview-label">Your integral:</span><span class="preview"></span></div>`;
    host.appendChild(block);
    const inputs = {};
    block.querySelectorAll('input.lim').forEach((el) => {
      const k = el.dataset.key;
      inputs[k] = el;
      el.addEventListener('input', () => {
        el.classList.remove('ok', 'bad', 'error');
        updatePreview(o);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') (state.picking ? reveal(o, k) : check());
        if (e.key === 'Escape') endPick();
      });
      el.addEventListener('mousedown', (e) => {
        if (!state.picking) return;
        e.preventDefault();
        reveal(o, k);
      });
    });
    builders[o] = { block, inputs, preview: block.querySelector('.preview') };
  }
}

function clearBuilder(o) {
  for (const k of KEYS) {
    const el = builders[o].inputs[k];
    unreveal(el);
    setLimit(el, '');
    el.classList.remove('ok', 'bad', 'error');
  }
  updatePreview(o);
}

function part(o, k) {
  const p = parseExpr(builders[o].inputs[k].value);
  if (p.empty) return '\\square';
  if (p.error) return '\\color{#dc2626}{?}';
  return p.tex;
}

function updatePreview(o) {
  builders[o].preview.innerHTML = tex(
    `\\int_{${part(o, 'a')}}^{${part(o, 'b')}}\\!\\int_{${part(o, 'lo')}}^{${part(o, 'hi')}} f(x,y)\\,${ORDER_INFO[o].label}`,
    true
  );
}

// The radio's choice (null if none yet).
const chosenOrder = () => {
  const r = document.querySelector('input[name=order]:checked');
  return r ? r.value : null;
};

// The orders the student is currently working on.
function activeOrders() {
  if (state.activity === 'reverse') return [state.target];
  if (state.mode === 'both') return ORDERS;
  const o = chosenOrder();
  return o ? [o] : [];
}

function updateBuilderVisibility() {
  const act = activeOrders();
  for (const o of ORDERS) builders[o].block.hidden = !act.includes(o);
}

// ---------- loading a problem ----------

function load(code) {
  let parsed = parseCode(code);
  if (!parsed) return load(newCode(state.mode));
  let problem = generate(parsed.t, parsed.seed);
  if (!MODES[parsed.mode].accepts(problem)) parsed = { ...parsed, mode: 'any' }; // hand-edited link
  code = `${parsed.mode}-${parsed.t + 1}-${parsed.seed}`;

  const mode = MODES[parsed.mode];
  state.mode = parsed.mode;
  state.activity = mode.activity;
  state.given = mode.given ? mode.given(parsed.seed) : null;
  state.target = state.given && other(state.given);
  state.code = code;
  state.problem = problem;
  state.poly = regionPolygon(problem);
  state.solved = { dydx: false, dxdy: false };
  history.replaceState(null, '', '#' + code);
  $('problem-code').textContent = code;
  $('problem-code').href = '#' + code;
  document.querySelectorAll('.mode-card').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
  const card = document.querySelector(`.mode-card[data-mode="${state.mode}"]`);
  const group = card.closest('.picker-group');
  const kind = $('problem-kind');
  kind.className = `problem-kind ${state.activity}`;
  kind.innerHTML = `${group.querySelector('.group-name').textContent}<span class="sep">·</span>${card.querySelector('.mode-title').innerHTML}`;

  if (state.activity === 'reverse') {
    const d = problem.orders[state.given];
    $('statement').innerHTML =
      `<span>Reverse the order of integration: rewrite this integral over a region $R$ as an integral in the order $${ORDER_INFO[state.target].label}$.</span>` +
      `<span class="given">${tex(integralTex(d, state.given), true)}</span>`;
  } else {
    $('statement').innerHTML = `Let $R$ be ${problem.statement}. ${mode.task}`;
  }
  renderMath($('statement'));

  state.plot = new RegionPlot($('plot'), problem, state.poly);
  if (state.activity === 'reverse') state.plot.showPointLabels(false); // no corners are given
  renderLegend();

  // order radios: shown only when the student must choose the order.
  // In the practice modes the (hidden) radio still records the order.
  $('order-choice').hidden = !choosesOrder(state.mode);
  document.querySelectorAll('input[name=order]').forEach((r) => {
    r.checked = r.value === state.mode;
  });

  for (const o of ORDERS) clearBuilder(o);
  updateBuilderVisibility();
  endPick();
  $('feedback').innerHTML = '';
  $('answer').hidden = true;
  cancelAnswerConfirm();
  state.answerSeen = false;
  $('answer-btn').textContent = 'Show answer';
  $('points-btn').hidden = state.activity === 'setup' && problem.pointsGiven;
  $('points-btn').textContent = 'Show intersection points';
  // Strips follow the order being set up. Only when there's more than one
  // order in play (setting up both, or reversing) can the student switch.
  $('strip-orient').hidden = !(state.mode === 'both' || state.activity === 'reverse');
  setRegionVisible(false);
  setStripOrientRadio(state.target === 'dxdy' ? 'h' : 'v');
  stopStrips();
}

function integralTex(d, o) {
  return `\\int_{${d.a.tex}}^{${d.b.tex}}\\!\\int_{${d.lo.tex}}^{${d.hi.tex}} f(x,y)\\,${ORDER_INFO[o].label}`;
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
  lg.innerHTML = curves.map((c, i) => `<span class="legend-item">${swatch(i)}${curveName(c)}</span>`).join('');
  renderMath(lg);
}

// ---------- checking ----------

function selfNote(o) {
  const d = state.problem.orders[o];
  const { inner, strips } = ORDER_INFO[o];
  return (
    `Each ${strips} strip starts and ends on the same curve, $${d.self}$. ` +
    `This order works only because we can solve $${d.self}$ for $${inner}$ on each side: ` +
    `$${inner} = ${d.lo.tex}$ and $${inner} = ${d.hi.tex}$.`
  );
}

function showMessages(msgs) {
  $('feedback').innerHTML = msgs.map((m) => `<div class="msg ${m.kind}">${m.html}</div>`).join('');
  renderMath($('feedback'));
}

function runCheck(o) {
  const b = builders[o];
  const vals = Object.fromEntries(KEYS.map((k) => [k, b.inputs[k].value]));
  const res = checkSetup(state.problem, o, vals, state.plot.regionBox);
  for (const k of KEYS) {
    const el = b.inputs[k];
    el.classList.remove('ok', 'bad', 'error');
    if (res.fields[k] && !el.classList.contains('revealed')) el.classList.add(res.fields[k]);
  }
  if (res.status === 'correct') state.solved[o] = true;
  return res;
}

function check() {
  endPick();
  const act = activeOrders();
  if (!act.length) {
    showMessages([{ kind: 'info', html: 'First choose an order of integration.' }]);
    return;
  }

  if (state.mode === 'both') {
    const results = ORDERS.map((o) => [o, runCheck(o)]);
    if (results.every(([, r]) => r.status === 'correct')) {
      showMessages([{ kind: 'good', html: '<b>Correct!</b> Both iterated integrals describe $R$.' }]);
      return;
    }
    const msgs = [];
    for (const [o, r] of results) {
      if (r.status === 'correct') msgs.push({ kind: 'good', html: `Your ${L(o)} integral is correct.` });
      else msgs.push(...r.messages.map((m) => ({ ...m, html: `<b>${L(o)}:</b> ${m.html}` })));
    }
    showMessages(msgs);
    return;
  }

  const o = act[0];
  const res = runCheck(o);
  let msgs = res.messages.slice();
  if (state.activity === 'reverse' && res.status !== 'correct') {
    const vals = Object.fromEntries(KEYS.map((k) => [k, builders[o].inputs[k].value]));
    if (keptOriginalLimits(state.problem, state.given, vals)) {
      msgs = [
        {
          kind: 'bad',
          html:
            `It looks like you kept the original limits and only changed $${ORDER_INFO[state.given].label}$ to $${ORDER_INFO[o].label}$. ` +
            `Reversing the order means describing the same region with ${ORDER_INFO[o].strips} strips instead, ` +
            `so the limits have to be worked out again from the region. Try sketching it first.`,
        },
      ];
    }
  }
  if (res.status === 'correct') {
    let extra = '';
    if (state.problem.orders[o].self) extra += ' ' + selfNote(o);
    if (state.activity === 'reverse') extra += ' Both integrals describe the same region.';
    if (choosesOrder(state.mode)) {
      const p = state.problem;
      const ot = other(o);
      if (!p.orders[ot]) {
        extra += ` ${whyUnavailable(p, ot)} So ${L(o)} is the right choice here.`;
      } else if (p.orders[ot].self) {
        extra += ` The ${L(ot)} order also works, but only because $${p.orders[ot].self}$ can be solved for $${ORDER_INFO[ot].inner}$ on each side.`;
      } else if (state.solved[ot]) {
        extra += ' You’ve now set it up in both orders.';
      } else {
        extra += ` This region can also be described in the ${L(ot)} order. Try it!`;
      }
    }
    msgs.unshift({ kind: 'good', html: `<b>Correct!</b>${extra}` });
  }
  showMessages(msgs);
}

// ---------- revealing one limit ----------

function startPick() {
  const act = activeOrders();
  if (!act.length) {
    showMessages([{ kind: 'info', html: 'First choose an order of integration.' }]);
    return;
  }
  if (act.length === 1 && !state.problem.orders[act[0]]) {
    // this order is unavailable: say so, as Check does
    showMessages(checkSetup(state.problem, act[0], {}, state.plot.regionBox).messages);
    return;
  }
  state.picking = true;
  $('builders').classList.add('picking');
  $('pick-prompt').hidden = false;
  $('reveal-btn').textContent = 'Cancel';
}

function endPick() {
  state.picking = false;
  $('builders').classList.remove('picking');
  $('pick-prompt').hidden = true;
  $('reveal-btn').textContent = 'Show a limit';
}

function reveal(o, k) {
  const lim = state.problem.orders[o][k];
  const el = builders[o].inputs[k];
  setLimit(el, lim.text ?? plainText(lim.s), lim.tex);
  el.classList.remove('ok', 'bad', 'error');
  el.classList.add('revealed');
  el.readOnly = true;
  el.title = 'This limit was revealed';
  endPick();
  updatePreview(o);
}

function unreveal(el) {
  el.classList.remove('revealed');
  el.readOnly = false;
  el.title = '';
}

// ---------- showing the region ----------

// The graph starts hidden so students sketch R themselves first.
function setRegionVisible(on) {
  $('region-view').hidden = !on;
  $('region-placeholder').hidden = on;
  if (!on) stopStrips();
  updateButtons();
}

// Gray out (and disable) buttons that don't apply right now.
function updateButtons() {
  const graph = regionVisible();
  const noOrder = activeOrders().length === 0;
  $('strip-btn').disabled = !graph || noOrder;
  $('points-btn').disabled = !graph;
  $('check-btn').disabled = noOrder;
  $('reveal-btn').disabled = noOrder;
}
const regionVisible = () => !$('region-view').hidden;

// ---------- strips ----------

function setStripOrientRadio(v) {
  document.querySelector(`input[name=strip-orient][value=${v}]`).checked = true;
}

function stripOrient() {
  if (!$('strip-orient').hidden) return document.querySelector('input[name=strip-orient]:checked').value;
  return activeOrders()[0] === 'dxdy' ? 'h' : 'v';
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

// The first click on Show answer suggests a smaller hint; a second click shows it.
// Skipped once the student has it right (they're just comparing).
function smallerHints() {
  const hints = [];
  if (!$('reveal-btn').disabled) hints.push('<b>Show a limit</b> to see just one of the limits');
  if (!regionVisible()) hints.push('<b>Show region</b> to check your sketch');
  else if (!$('strip-btn').disabled && !state.strips) hints.push('<b>Show strips</b> to see how the strips enter and leave $R$');
  return hints;
}

function askBeforeAnswer() {
  state.answerAsked = true;
  const btn = $('answer-btn');
  btn.textContent = 'Yes, show the answer';
  btn.classList.add('confirming');
  const hints = smallerHints();
  const lead = hints.length
    ? `Before you look at the whole answer, try a smaller hint: ${hints.join(', or ')}.`
    : 'Are you sure you want to see the whole answer?';
  showMessages([{ kind: 'info nudge', html: `${lead} Still stuck? Click <b>Yes, show the answer</b>.` }]);
}

function cancelAnswerConfirm() {
  if (!state.answerAsked) return;
  state.answerAsked = false;
  $('answer-btn').textContent = 'Show answer';
  $('answer-btn').classList.remove('confirming');
  document.querySelectorAll('#feedback .nudge').forEach((m) => m.remove());
}

function showAnswer() {
  const box = $('answer');
  if (!box.hidden) {
    box.hidden = true;
    $('answer-btn').textContent = 'Show answer';
    return;
  }
  const act = activeOrders();
  const solved = act.length > 0 && act.every((o) => state.solved[o]);
  if (!state.answerAsked && !solved && !state.answerSeen) {
    askBeforeAnswer();
    return;
  }
  cancelAnswerConfirm();
  state.answerSeen = true;
  const shown =
    state.activity === 'reverse'
      ? [state.target]
      : state.mode === 'dydx' || state.mode === 'dxdy'
        ? [state.mode]
        : ORDERS;
  const rows = shown.map((o) => {
    const d = state.problem.orders[o];
    if (!d) {
      const why = state.problem.why && state.problem.why[o];
      const text =
        why && why.kind === 'inverse'
          ? `is not practical: you would need to solve $${why.tex}$ for $${ORDER_INFO[o].inner}$.`
          : 'would require splitting $R$ into more than one integral.';
      return `<div class="answer-row"><span>The order ${L(o)} ${text}</span></div>`;
    }
    const integral = tex(integralTex(d, o), true);
    const note = d.self
      ? `<span class="answer-note">(works only because $${d.self}$ can be solved for $${ORDER_INFO[o].inner}$ on each side)</span>`
      : '';
    return `<div class="answer-row">${integral}${note}</div>`;
  });
  box.innerHTML = rows.join('');
  renderMath(box);
  box.hidden = false;
  $('answer-btn').textContent = 'Hide answer';
}

// ---------- wiring ----------

function init() {
  document.querySelectorAll('.tex[data-tex]').forEach((n) => {
    n.innerHTML = tex(n.dataset.tex);
  });
  makeBuilders();
  const kb = $('mathkb-toggle');
  kb.checked = mathInputSaved();
  if (kb.checked) setMathInput(true);
  kb.addEventListener('change', () => setMathInput(kb.checked));

  document.querySelectorAll('.mode-card').forEach((b) =>
    b.addEventListener('click', () => load(newCode(b.dataset.mode)))
  );
  document.querySelectorAll('input[name=order]').forEach((r) =>
    r.addEventListener('change', () => {
      $('feedback').innerHTML = '';
      endPick();
      updateBuilderVisibility();
      updateButtons();
      setStripOrientRadio(r.value === 'dydx' ? 'v' : 'h');
      if (state.strips) startStrips();
    })
  );
  document.querySelectorAll('input[name=strip-orient]').forEach((r) =>
    r.addEventListener('change', () => state.strips && startStrips())
  );
  $('check-btn').addEventListener('click', check);
  $('region-btn').addEventListener('click', () => setRegionVisible(true));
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
  // Doing anything else (a hint, a check, typing) withdraws the "are you sure?".
  const withdraw = (e) => {
    if (state.answerAsked && !e.target.closest('#answer-btn')) cancelAnswerConfirm();
  };
  document.addEventListener('click', withdraw, true);
  $('builders').addEventListener('input', withdraw);
  $('reveal-btn').addEventListener('click', () => (state.picking ? endPick() : startPick()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') endPick();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash.slice(1) !== state.code) load(location.hash.slice(1));
  });

  load(parseCode(location.hash) ? location.hash.slice(1) : newCode('any'));
}

init();

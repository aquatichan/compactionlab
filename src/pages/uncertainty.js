import { h, more, mm, slider } from '../components/dom.js';
import { createBlock, rulerMax } from '../components/block.js';
import { createChart, niceMax, thin } from '../components/chart.js';
import { runScenario, runEnsemble, at, refusalReason, defaultParams, RANGES, DT, ENSEMBLE } from '../lib/scenario.js';
import { twin } from '../lib/twin.js';

export function uncertaintyPage(root, app) {
  const { store } = app;
  const t = twin();
  let draft = { ...store.get().params }, bands = null, run = null, showBand = true, pending = 0;

  const block = createBlock({ label: 'Earth block with see-through layers marking the 10th to 90th percentile of 200 soil parameter draws.' });
  const summary = h('p', { class: 'readout', role: 'status' });
  const refusal = h('div', { class: 'refusal', role: 'alert', hidden: true });
  const chart = createChart('The soil guess changes the answer a lot', {
    y: 'Millimetres the land has sunk', x: 'Years from start',
    legend: [['Total, your settings', '#17130f'], ['Permanent, your settings', '#b23a1e'], ['8 in 10 guesses, total', '#cfc8b8', 'fill'], ['8 in 10 guesses, permanent', '#d4a08a', 'fill']],
  });
  const toggle = h('button', { id: 'band', 'aria-pressed': 'true', onclick: () => { showBand = !showBand; render(); } });

  const field = (key, label, format, hint) => slider({
    id: key, label, range: RANGES[key], value: draft[key], format, hint,
    onInput: v => { draft = { ...draft, [key]: v }; apply(); },
  });
  const sci = v => `${(v * 1e5).toFixed(1)}×10⁻⁵ /m`;
  const fields = {
    inelasticStoragePerM: field('inelasticStoragePerM', 'Permanent squeeze (inelastic storage, Ssv)', sci, 'Higher means more sinking that never comes back'),
    elasticStoragePerM: field('elasticStoragePerM', 'Springy squeeze (elastic storage, Sse)', sci, 'Higher means more sinking that does come back'),
    thicknessM: field('thicknessM', 'Thickness of the clay layer', v => `${v} m`, 'Thicker clay can sink further'),
    tauYears: field('tauYears', 'How slowly the clay drains (delay, τ)', v => `${v.toFixed(2)} yr`, 'Longer means sinking keeps going after pumping stops'),
  };

  function apply() {
    const reason = refusalReason(draft);
    refusal.hidden = !reason;
    block.el.classList.toggle('refused', !!reason);
    if (reason) {
      refusal.innerHTML = `<h2>No forecast for these settings</h2><p>The model refuses: <b>${reason}</b>.</p>` +
        '<p>Clay squeezed for the first time gives way more easily than clay that is springing back, so S<sub>sv</sub> cannot be smaller than S<sub>se</sub>. ' +
        'The picture keeps the last valid settings, and so do the other pages.</p>';
      return;
    }
    store.params(draft);
  }

  function compute() {
    const { params, scenario } = store.get();
    run = runScenario(params, scenario);
    bands = runEnsemble(params, scenario);
    render();
  }

  function render() {
    const { scenario } = store.get();
    const snap = at(run, scenario.pumpYears);
    const i = snap.index;
    const ghost = showBand ? {
      total: [bands.total.p10[i], bands.total.p90[i]],
      permanent: [bands.permanent.p10[i], bands.permanent.p90[i]],
    } : null;
    block.draw(snap, { rate: scenario.rate, max: rulerMax(Math.max(...bands.total.p90, ...run.total)), ghost });
    summary.innerHTML = `After ${scenario.pumpYears} years of pumping, 8 in 10 guesses put the sinking between <b class="num">${mm(bands.total.p10[i])}</b> and ` +
      `<b class="num">${mm(bands.total.p90[i])}</b>, and the permanent part between <b class="num scar">${mm(bands.permanent.p10[i])}</b> and ` +
      `<b class="num scar">${mm(bands.permanent.p90[i])}</b> (the 10th to 90th percentile of ${ENSEMBLE.members} draws, seed ${ENSEMBLE.seed}).`;
    toggle.textContent = showBand ? 'Hide the range' : 'Show the range';
    toggle.setAttribute('aria-pressed', String(showBand));
    const x = thin(run.total, DT).x, pick = v => thin(v, DT).y;
    chart.draw({
      xMax: run.years, yMax: niceMax(Math.max(...bands.total.p90, 1)), down: true, xLabel: 'years', yLabel: 'mm',
      bands: showBand ? [
        { x, lo: pick(bands.total.p10), hi: pick(bands.total.p90), color: '#17130f', opacity: 0.14 },
        { x, lo: pick(bands.permanent.p10), hi: pick(bands.permanent.p90), color: '#b23a1e', opacity: 0.22 },
      ] : [],
      series: [{ x, y: pick(run.total), color: '#17130f' }, { x, y: pick(run.permanent), color: '#b23a1e' }],
    });
  }

  root.append(h('section', { class: 'uncertainty' },
    h('h1', {}, 'Nobody knows the soil exactly, so we try 200 guesses'),
    h('p', { class: 'intro' }, 'Move a slider to change the soil. Faded layers show the low and high ends.'),
    block.el,
    summary,
    h('div', { class: 'controls' }, Object.values(fields).map(f => f.el)),
    refusal,
    h('div', { class: 'transport' }, toggle,
      h('button', { id: 'soil-reset', onclick: () => {
        draft = defaultParams();
        for (const [key, f] of Object.entries(fields)) f.set(draft[key]);
        apply();
      } }, 'Restore default soil')),
    h('p', { class: 'key' }, 'The range covers soil guesses only, not whether the model is right.'),
    more('Chart over time, and what this range is not', chart.el, h('div', { class: 'honesty', html:
      '<p>It covers only <b>not knowing the soil</b>: how easily it squeezes, how thick it is and how slowly it drains are redrawn 200 times. It says nothing about whether the model itself is right, ' +
      'and this band has not been scored against held-out data.</p>' +
      `<p>In the made-up station test, a separate “likely range” (80% interval) contained the true value at <b class="num">${t.covered} of ${t.holdoutCount}</b> ` +
      `hidden stations, but it was typically <b class="num">${t.text.width} mm a year</b> wide. That is so wide that always being inside it proves little.</p>` })),
  ));

  // Recompute at most once per frame while a slider is moving.
  const unsubscribe = store.subscribe(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(compute);
  });
  compute();

  return {
    keys(e) {
      if (e.key === ' ') { showBand = !showBand; render(); return true; }
      return false;
    },
    actions: { pause() {} },
    destroy() { cancelAnimationFrame(pending); unsubscribe(); block.destroy(); chart.destroy(); },
  };
}

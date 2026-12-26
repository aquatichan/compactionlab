import { h, mm, metres, slider, player, calm } from '../components/dom.js';
import { createBlock, rulerMax } from '../components/block.js';
import { createChart, niceMax, thin } from '../components/chart.js';
import { runScenario, at, permanentFraction, RANGES, DT } from '../lib/scenario.js';
import { cite } from '../lib/refs.js';

const SPEED = 3; // years per second

export function labPage(root, app, options = {}) {
  const { store } = app;
  let run = null, year = 0, crossingHeld = false, last = '';

  const block = createBlock({
    label: 'Cut block of ground with a pumping well, at the current year of your scenario.',
    pump: {
      get: () => store.get().scenario.rate,
      set: rate => { store.scenario({ rate }); if (!clock.playing && year === 0 && rate > 0) play(); },
    },
  });
  const clock = player((y, playing) => {
    const crossed = run.crossing;
    if (playing && crossed && !crossingHeld && year < crossed.year && y >= crossed.year) {
      crossingHeld = true;
      clock.seek(crossed.year);
      clock.hold(2);
      y = crossed.year;
    }
    year = y;
    render();
    if (!playing) store.set({ year });
  });

  const status = h('p', { class: 'status', role: 'status' });
  const playButton = h('button', { class: 'primary', id: 'play', onclick: () => toggle() });
  const releaseButton = h('button', { id: 'release', onclick: () => release() }, 'Release the pump');
  const restartButton = h('button', { id: 'restart', onclick: () => { clock.stop(); setYear(0); } }, 'Back to year 0');
  const scrub = slider({
    id: 'year', label: 'Year', range: [0, 60, 0.5], value: 0, format: v => v.toFixed(1),
    onInput: v => { clock.stop(); setYear(v); },
  });
  const numbers = h('div', { class: 'numbers' });
  const memory = h('p', { class: 'ledger' });
  const split = h('div', { class: 'split' });

  const field = (key, label, format) => slider({
    id: key, label, range: RANGES[key], value: store.get().scenario[key], format,
    onInput: v => store.scenario({ [key]: v }),
  });
  const fields = {
    rate: field('rate', 'How fast the water level falls', v => `${v.toFixed(2)} m/yr`),
    pumpYears: field('pumpYears', 'Years of pumping', v => `${v} yr`),
    refillRate: field('refillRate', 'How fast the water comes back', v => `${v.toFixed(2)} m/yr`),
    refillYears: field('refillYears', 'Years of refilling', v => `${v} yr`),
    priorLowM: field('priorLowM', 'Lowest water the clay has had before', v => `${v} m down`),
  };

  const headChart = createChart('The clay’s pressure lags behind the water', {
    y: 'Metres below the starting water level', x: 'Years from start',
    legend: [['Water level', '#1d5fae'], ['Pressure inside the clay', '#1d5fae', 'dashed'], ['Lowest the clay has had', '#c9bfae', 'thick']],
  });
  const sinkChart = createChart('Most of the sinking does not come back', {
    y: 'Millimetres the land has sunk', x: 'Years from start',
    legend: [['Total sinking', '#17130f'], ['Permanent part', '#b23a1e', 'fill']],
  });

  function setYear(v) {
    year = Math.max(0, Math.min(run.years, v));
    crossingHeld = !!run.crossing && year >= run.crossing.year;
    store.set({ year });
  }
  function play(speed = SPEED, end = run.years) {
    if (year >= run.years) year = 0;
    crossingHeld = !!run.crossing && year >= run.crossing.year;
    clock.play(year, end, speed);
  }
  function toggle() {
    if (calm()) { setYear(year >= run.years ? 0 : year + 2); return; }
    if (clock.playing) { clock.stop(); store.set({ year }); render(); } else play();
  }
  /** Stop pumping now and start refilling. */
  function release() {
    const sc = store.get().scenario;
    if (year >= sc.pumpYears || year < 1) return;
    const playing = clock.playing;
    clock.stop();
    const pumpYears = Math.max(1, Math.round(year * 2) / 2);
    year = pumpYears;
    store.scenario({
      pumpYears, refillRate: sc.refillRate || sc.rate || 1, refillYears: Math.max(10, sc.refillYears),
    });
    if (playing || !calm()) play();
  }

  function phaseText(snap) {
    const sc = store.get().scenario;
    const i = snap.index;
    const growing = i > 0 && run.permanent[i] - run.permanent[i - 1] > 0.02;
    const released = snap.year > sc.pumpYears;
    if (i === 0) return 'Press play, or pull the pump handle down.';
    if (released && growing) return 'Pump released, but water is still leaving the clay. The red is still growing.';
    if (released && snap.permanentMm > 1) return 'Refilling. The springy part comes back; the red stays.';
    if (released) return 'Refilling. All of it springs back.';
    if (growing) return 'Past the old low: this part of the sinking never comes back.';
    if (sc.rate === 0) return 'The pump is off.';
    if (snap.permanentMm > 1) return 'The clay is holding its old damage.';
    return 'Above the old low: the clay is only flexing. All of it would spring back.';
  }

  function splitHtml() {
    const sc = store.get().scenario, p = store.get().params;
    const virgin = p.inelasticStoragePerM * p.thicknessM * 1000, elastic = p.elasticStoragePerM * p.thicknessM * 1000;
    const rule = `Past that point, each extra metre of water lost sinks the land <b class="num">${virgin.toFixed(1)} mm</b>, mostly for good. ` +
      `Before it, only <b class="num">${elastic.toFixed(1)} mm</b>, which comes back.`;
    const c = run.crossing;
    if (c) {
      if (year + 1e-9 < c.year) return `<p>Clay “remembers” the lowest water it has had, here ${sc.priorLowM} m down. It passes that point in year <b class="num">${c.year.toFixed(1)}</b>.</p>`;
      const a = c.fromM - c.lineM, b = c.lineM - c.toM, total = a + b;
      return `<h2>The moment it passed the old low: year <span class="num">${c.year.toFixed(1)}</span></h2>` +
        `<div class="splitbar" aria-hidden="true"><span class="el" style="flex:${a / total}"></span><span class="in" style="flex:${b / total}"></span></div>` +
        `<p><b class="num">${a.toFixed(3)} m</b> of water drop before the line: <b class="num">${c.elasticMm.toFixed(2)} mm</b> of springy (elastic) sinking. ` +
        `<b class="num">${b.toFixed(3)} m</b> after it: <b class="num scar">${c.inelasticMm.toFixed(2)} mm</b> of inelastic sinking. ${rule}</p>`;
    }
    if (sc.priorLowM === 0) return `<p>This clay had never been pumped, so it is past the line from the first month. ${rule}</p>`;
    return `<p>In this scenario the pressure in the clay never falls below its old low of ${sc.priorLowM} m, so nothing is permanent. Pump harder or longer to cross it.</p>`;
  }

  function render() {
    const sc = store.get().scenario;
    const snap = at(run, year);
    const released = snap.year > sc.pumpYears;
    const pumping = !released && sc.rate > 0;
    block.draw(snap, { rate: pumping ? sc.rate : 0, max: rulerMax(Math.max(...run.total)), flowing: clock.playing });
    numbers.innerHTML =
      `<p><span class="num big">${mm(snap.totalMm)}</span> the land has sunk</p>` +
      `<p><span class="num big water">${mm(snap.springyMm)}</span> would come back</p>` +
      `<p><span class="num big scar">${snap.permanentMm > 0.05 && snap.permanentMm < 1 ? 'under 1 mm' : mm(snap.permanentMm)}</span> is permanent` +
      `${snap.permanentMm >= 1 ? ` (${Math.round(permanentFraction(snap) * 100)}%)` : ''}</p>`;
    memory.innerHTML = `Water level (h): ${metres(snap.headM)}. Water pressure inside the clay (h<sub>i</sub>): ${metres(snap.interbedM)}. ` +
      `Lowest the clay has had (preconsolidation, h<sub>pc</sub>): ${metres(snap.lowM)}. Model’s running totals ${cite(2)}: ` +
      `springy (elastic) ${mm(snap.elasticMm).replace('-', '−')}, inelastic (all squeeze below the old low) ${mm(snap.inelasticMm)}.`;
    const nextStatus = phaseText(snap);
    if (nextStatus !== last) status.textContent = last = nextStatus;
    const html = splitHtml();
    if (split.dataset.html !== html) { split.dataset.html = html; split.innerHTML = html; }
    scrub.input.max = run.years;
    scrub.set(Math.round(snap.year * 2) / 2);
    playButton.textContent = calm() ? 'Step 2 years' : clock.playing ? 'Pause' : year >= run.years ? 'Play again' : 'Play';
    releaseButton.disabled = released || snap.year < 1 || sc.rate === 0;

    const xMax = run.years, x = thin(run.head, DT).x, pick = values => thin(values, DT).y;
    headChart.draw({
      xMax, yMax: niceMax(Math.max(-Math.min(...run.head), sc.priorLowM, 1)), down: true, xLabel: 'years', yLabel: 'm',
      marker: snap.year,
      series: [
        { x, y: pick(run.preconsolidation).map(v => -v), color: '#c9bfae', width: 9 },
        { x, y: pick(run.head).map(v => -v), color: '#1d5fae' },
        { x, y: pick(run.interbed).map(v => -v), color: '#1d5fae', dash: '7 5' },
      ],
    });
    const share = permanentFraction(at(run, run.years));
    sinkChart.title(share > 0.5 ? 'Most of the sinking does not come back' : share > 0.005 ? 'Part of the sinking does not come back' : 'All of this sinking can come back');
    sinkChart.draw({
      xMax, yMax: niceMax(Math.max(...run.total, 1)), down: true, xLabel: 'years', yLabel: 'mm', marker: snap.year,
      areas: [{ x, y: pick(run.permanent), color: '#b23a1e' }],
      series: [{ x, y: pick(run.total), color: '#17130f' }],
    });
  }

  function update() {
    const { params, scenario } = store.get();
    run = runScenario(params, scenario);
    year = Math.min(year, run.years);
    if (clock.playing && clock.end > run.years) clock.play(year, run.years, clock.speed);
    for (const [key, f] of Object.entries(fields)) f.set(scenario[key]);
    render();
  }

  root.append(h('section', { class: 'lab' },
    h('h1', {}, 'Pump the water down, then let it come back'),
    h('p', { class: 'intro' }, 'Press Play or move the sliders. Rust red is sinking that never comes back: more red means more ground lost for good.'),
    block.el,
    status,
    h('div', { class: 'transport' }, playButton, releaseButton, restartButton, scrub.el),
    numbers,
    split,
    h('div', { class: 'controls' }, Object.values(fields).map(f => f.el)),
    h('details', {}, h('summary', {}, 'Show the model’s internal values'), memory),
    h('div', { class: 'proof-row' }, headChart.el, sinkChart.el),
    h('p', { class: 'key', html: `Based on a simplified form of the USGS MODFLOW subsidence package ${cite(1)}. “Permanent” is what would remain after a full refill; ` +
      'the running totals count all squeeze below the old low as permanent, although a tenth of it still rebounds at default settings.' }),
  ));

  const unsubscribe = store.subscribe(() => {
    const { params, scenario } = store.get();
    const next = JSON.stringify([params, scenario]);
    if (next !== inputs) { inputs = next; update(); } else if (!clock.playing) { year = store.get().year ?? year; render(); }
  });
  let inputs = JSON.stringify([store.get().params, store.get().scenario]);
  run = runScenario(store.get().params, store.get().scenario);
  year = Math.min(store.get().year ?? store.get().scenario.pumpYears, run.years);
  update();
  if (options.autoplay && !calm()) { year = 0; play(); }

  return {
    keys(e) {
      if (e.key === ' ') { toggle(); return true; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        clock.stop(); setYear(year + (e.key === 'ArrowRight' ? 1 : -1)); return true;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const rate = store.get().scenario.rate + (e.key === 'ArrowDown' ? 0.05 : -0.05);
        store.scenario({ rate: Math.max(0, Math.min(1.5, Math.round(rate * 20) / 20)) });
        return true;
      }
      return false;
    },
    actions: {
      playTo(target, seconds) {
        const from = year;
        play(Math.max(0.1, (target - from) / seconds), Math.min(target, run.years));
      },
      seek(v) { clock.stop(); setYear(v); },
      pause() { clock.stop(); store.set({ year }); render(); },
    },
    destroy() { clock.stop(); unsubscribe(); block.destroy(); headChart.destroy(); sinkChart.destroy(); },
  };
}

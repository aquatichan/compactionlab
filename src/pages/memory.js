import { h, mm, slider, player, calm } from '../components/dom.js';
import { createBlock, rulerMax } from '../components/block.js';
import { createChart, niceMax, thin } from '../components/chart.js';
import { memoryRuns, at, MEMORY_YEARS, MEMORY_FINAL_START, DT } from '../lib/scenario.js';
import { cite } from '../lib/refs.js';

export function memoryPage(root, app) {
  const { store } = app;
  let runs = null, year = MEMORY_YEARS;

  const blocks = {
    deep: createBlock({ label: 'History A: pumped deep, refilled, then pumped again.', compact: true }),
    mild: createBlock({ label: 'History B: pumped only once.', compact: true }),
  };
  const notes = { deep: h('p', { class: 'readout' }), mild: h('p', { class: 'readout' }) };
  const gap = h('p', { class: 'gap', role: 'status' });
  const cost = h('p', { class: 'cost' });
  const playButton = h('button', { class: 'primary', id: 'mem-play', onclick: () => toggle() });
  const scrub = slider({
    id: 'mem-year', label: 'Year', range: [0, MEMORY_YEARS, 0.5], value: year, format: v => v.toFixed(1),
    onInput: v => { clock.stop(); year = v; render(); },
  });
  const depth = (key, label) => slider({
    id: key, label, range: [0, 30, 1], value: store.get().memory[key], format: v => `${v} m down`,
    onInput: v => store.memory({ [key]: v }),
  });
  const earlier = depth('earlierM', 'History A’s first pumping reached');
  const final = depth('finalM', 'Both finish pumping down to');
  const chart = createChart('Past pumping leaves one place sunk far deeper', {
    y: 'Millimetres the land has sunk', x: 'Years from start',
    legend: [['A: total', '#17130f'], ['B: total', '#17130f', 'dashed'], ['A: permanent', '#b23a1e'], ['B: permanent', '#b23a1e', 'dashed']],
  });

  const clock = player((y, playing) => { year = y; render(playing); });
  function toggle() {
    if (calm()) { year = year >= MEMORY_YEARS ? 0 : Math.min(MEMORY_YEARS, year + 4); render(); return; }
    if (clock.playing) { clock.stop(); render(); } else clock.play(year >= MEMORY_YEARS ? 0 : year, MEMORY_YEARS, 5);
  }

  function render() {
    const { earlierM, finalM } = store.get().memory;
    const max = rulerMax(Math.max(...runs.deep.total, ...runs.mild.total));
    const snaps = {};
    for (const key of ['deep', 'mild']) {
      const s = snaps[key] = at(runs[key], year);
      const run = runs[key], i = s.index;
      const falling = i > 0 && run.head[i] < run.head[i - 1];
      blocks[key].draw(s, { rate: falling ? 0.6 : 0, max, flowing: clock.playing });
      notes[key].innerHTML = `Sunk <b class="num">${mm(s.totalMm)}</b>, of which <b class="num scar">${mm(s.permanentMm)}</b> is permanent`;
    }
    const diff = Math.abs(snaps.deep.totalMm - snaps.mild.totalMm);
    const same = Math.abs(snaps.deep.headM - snaps.mild.headM) < 0.05;
    gap.innerHTML = `<span class="num big">${mm(diff)}</span> apart${same ? ' with the water at the same level' : ''}. ` +
      `<br>${year >= MEMORY_FINAL_START ? (diff > 10 ? 'History matters. Today’s water level alone cannot tell these apart.' : 'With these settings the two end up about the same.') : 'Watch the last pumping, which is identical for both.'}`;
    cost.innerHTML = `The last pumping, the same ${finalM} m in both, costs history A <b class="num">${mm(runs.finalCostDeepMm)}</b> ` +
      `and history B <b class="num">${mm(runs.finalCostMildMm)}</b>. ` +
      (finalM <= earlierM
        ? 'A stays above the lowest level it has had, so pumping again barely sinks it: the clay only flexes.'
        : 'A goes below the lowest level it has had, so permanent sinking starts again.');
    scrub.set(Math.round(year * 2) / 2);
    playButton.textContent = calm() ? 'Step 4 years' : clock.playing ? 'Pause' : year >= MEMORY_YEARS ? 'Play both histories' : 'Play';
    const x = thin(runs.deep.total, DT).x, pick = v => thin(v, DT).y;
    const lead = runs.deep.permanent[runs.deep.permanent.length - 1] - runs.mild.permanent[runs.mild.permanent.length - 1];
    chart.title(lead > 10 ? 'Past pumping leaves place A sunk deeper' : lead < -10 ? 'Place B ends up sunk deeper' : 'These two histories end up about the same');
    chart.draw({
      xMax: MEMORY_YEARS, yMax: niceMax(Math.max(...runs.deep.total, ...runs.mild.total, 1)), down: true,
      xLabel: 'years', yLabel: 'mm', marker: year,
      series: [
        { x, y: pick(runs.deep.total), color: '#17130f' },
        { x, y: pick(runs.mild.total), color: '#17130f', dash: '8 5' },
        { x, y: pick(runs.deep.permanent), color: '#b23a1e' },
        { x, y: pick(runs.mild.permanent), color: '#b23a1e', dash: '8 5' },
      ],
    });
  }

  function update() {
    const { params, memory } = store.get();
    runs = memoryRuns(params, memory);
    earlier.set(memory.earlierM);
    final.set(memory.finalM);
    render();
  }

  root.append(h('section', { class: 'memory' },
    h('h1', {}, 'Same water level today, very different ground'),
    h('p', { class: 'intro' }, 'Clay remembers past pumping. Press Play to compare two places: one was pumped deep once before, one never was.'),
    h('div', { class: 'twins' },
      h('figure', {}, h('figcaption', {}, 'A: pumped deep, refilled, pumped again'), blocks.deep.el, notes.deep),
      h('figure', {}, h('figcaption', {}, 'B: pumped only once'), blocks.mild.el, notes.mild)),
    gap,
    h('div', { class: 'transport' }, playButton, scrub.el),
    cost,
    h('div', { class: 'controls' }, earlier.el, final.el),
    chart.el,
    h('div', { class: 'real', html:
      '<h2>Seen in real life: Houston-Galveston</h2>' +
      '<p>After groundwater withdrawal was cut from 4.3 to 3.0 million cubic metres a day (1976 to 2001), water levels rose and permanent squeezing slowed, ' +
      `from as much as about 40 mm a year in the early 1980s to almost nothing by 2000 in some areas ${cite(8)}. ` +
      `Land rose back only in places. About 90% of the compaction is permanent (Gabrysch and Bonnett 1975, as reported in ${cite(8)}).</p>` +
      `<p>The same study found slow creep of up to 8.49 mm a year that carried on, which this simulator does not model ${cite(8)}. ` +
      'These are published measurements, not inputs or checks for the pictures above.</p>' }),
    h('p', { class: 'key' }, 'Both places use the soil settings from the “What if” page.'),
  ));

  const unsubscribe = store.subscribe(update);
  update();

  return {
    keys(e) {
      if (e.key === ' ') { toggle(); return true; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        clock.stop(); year = Math.max(0, Math.min(MEMORY_YEARS, year + (e.key === 'ArrowRight' ? 1 : -1))); render(); return true;
      }
      return false;
    },
    actions: {
      playAll(seconds) { clock.play(0, MEMORY_YEARS, MEMORY_YEARS / seconds); },
      pause() { clock.stop(); render(); },
    },
    destroy() { clock.stop(); unsubscribe(); blocks.deep.destroy(); blocks.mild.destroy(); chart.destroy(); },
  };
}

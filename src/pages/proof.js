import { h, more } from '../components/dom.js';
import { twin, memoryTest } from '../lib/twin.js';
import { cite } from '../lib/refs.js';

const signed = v => v.toFixed(2).replace('-', '−');

// Both charts share one look: ink is the model, everything else is what it is compared with.
const MARKS = {
  ink: (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#17130f"/>`,
  ring: (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#17130f" stroke-width="1.6"/>`,
  tan: (x, y, r) => `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#9a7b45"/>`,
};
const txt = (x, y, s, extra = '') => `<text x="${x}" y="${y}" font-size="12" ${extra}>${s}</text>`;

function axis(max, step, px, height) {
  let s = '';
  for (let v = 0; v <= max; v += step) {
    s += `<line x1="${px(v)}" x2="${px(v)}" y1="4" y2="${height}" stroke="#17130f" opacity="${v ? 0.12 : 0.6}"/>` + txt(px(v), height + 15, v, 'text-anchor="middle" class="num"');
  }
  return s;
}

/** Each hidden station's miss, by method. Sorted by how badly the neighbour guess does. */
function stationChart(rows) {
  const miss = (r, key) => Math.abs(r[key] - r.observedRateMmPerYr);
  const list = [...rows].sort((a, b) => miss(b, 'idwRateMmPerYr') - miss(a, 'idwRateMmPerYr'));
  const max = Math.ceil(Math.max(...rows.flatMap(r => ['physicsRateMmPerYr', 'idwRateMmPerYr', 'linearRateMmPerYr'].map(k => miss(r, k)))) / 2) * 2;
  const px = v => 58 + v / max * 330, H = list.length * 24 + 8;
  let s = axis(max, 2, px, H);
  list.forEach((r, i) => {
    const y = 18 + i * 24;
    const m = miss(r, 'physicsRateMmPerYr'), n = miss(r, 'idwRateMmPerYr'), l = miss(r, 'linearRateMmPerYr');
    s += txt(50, y + 4, r.id, 'text-anchor="end"');
    s += `<line x1="${px(Math.min(m, n, l))}" x2="${px(Math.max(m, n, l))}" y1="${y}" y2="${y}" stroke="#17130f" opacity="0.3"/>`;
    s += MARKS.tan(px(n), y, 5) + MARKS.ink(px(m), y, 4.5) + MARKS.ring(px(l), y, 7);
  });
  return { s, H: H + 34, foot: txt(388, H + 31, 'Miss, mm a year', 'text-anchor="end"') };
}

const NAMES = {
  memory: 'Model that remembers past pumping', oldLowFormula: 'Simple formula told the old low',
  noMemory: 'Same model, memory switched off', oneLine: 'One-line formula', neighbour: 'Guessing from nearby stations',
};

/** Twenty runs for each method: every dot is one run, the bar is the middle one. */
function runChart(result) {
  const keys = Object.keys(NAMES);
  const max = Math.ceil(Math.max(...keys.map(k => result.methods[k].max)) / 5) * 5;
  const px = v => 8 + v / max * 380, H = keys.length * 50 + 6;
  let s = axis(max, 5, px, H);
  keys.forEach((k, i) => {
    const y = 16 + i * 50, m = result.methods[k];
    s += txt(14, y, `${NAMES[k]}: ${m.median.toFixed(1)}`, `font-weight="${k === 'memory' ? 800 : 500}" stroke="#efe6d2" stroke-width="4" paint-order="stroke"`);
    for (const v of m.values) s += `<circle cx="${px(v)}" cy="${y + 17}" r="4" fill="${k === 'memory' ? '#17130f' : '#9a7b45'}" opacity="0.55"/>`;
    s += `<line x1="${px(m.median)}" x2="${px(m.median)}" y1="${y + 6}" y2="${y + 28}" stroke="#17130f" stroke-width="3"/>`;
  });
  return { s, H: H + 34, foot: txt(388, H + 31, 'Typical miss in one run, mm a year. Left is better.', 'text-anchor="end"') };
}

const figure = (label, { s, H, foot }) =>
  `<svg class="compare" viewBox="0 0 400 ${H}" role="img" aria-label="${label}">${s}${foot}</svg>`;

function fieldSvg(stations) {
  const at = v => 30 + v * 4.25; // 80 km across 340 px
  let s = '<rect x="30" y="30" width="340" height="340" fill="none" stroke="#17130f" stroke-width="1" opacity="0.3"/>';
  for (const k of [0, 40, 80]) {
    s += `<text x="${at(k)}" y="388" text-anchor="middle" font-size="15" class="num">${k}</text>`;
    s += `<text x="24" y="${400 - at(k) + 4}" text-anchor="end" font-size="15" class="num">${k}</text>`;
  }
  s += '<text x="200" y="410" text-anchor="middle" font-size="15">80 × 80 km, made up</text>';
  for (const st of stations) {
    const x = at(st.xKm), y = 400 - at(st.yKm);
    s += st.held
      ? `<g class="held" tabindex="0" role="button" data-id="${st.id}" aria-label="Held-out station ${st.id}">` +
        `<circle cx="${x}" cy="${y}" r="15" fill="transparent"/><rect x="${x - 7}" y="${y - 7}" width="14" height="14" fill="#17130f"/>` +
        `<text x="${x}" y="${y - 12}" text-anchor="middle" font-size="15" stroke="#efe6d2" stroke-width="4" paint-order="stroke">${st.id.slice(4)}</text></g>`
      : `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#17130f" stroke-width="2"/>`;
  }
  return s;
}

export function proofPage(root, app) {
  let t;
  try {
    t = twin();
  } catch (error) {
    root.append(h('section', {}, h('h1', {}, 'The test could not run'),
      h('p', { role: 'alert' }, `No numbers are shown because the computation failed: ${error.message}`)));
    return { destroy() {} };
  }
  const past = memoryTest(), mm = k => past.methods[k].median.toFixed(1);
  const key = (mark, label) => `<li><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${MARKS[mark](8, 8, mark === 'ring' ? 6 : 5)}</svg>${label}</li>`;
  const row = (name, m) => `<tr><th scope="row">${name}</th><td class="num">${m.rmseMmPerYr.toFixed(2)}</td>` +
    `<td class="num">${m.maeMmPerYr.toFixed(2)}</td><td class="num">${signed(m.biasMmPerYr)}</td></tr>`;

  const detail = h('div', { class: 'station', role: 'status' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 416');
  svg.setAttribute('aria-label', 'Simulated station field. Hollow circles are the 28 calibration stations, filled squares the 12 held out.');
  svg.innerHTML = fieldSvg(t.stations);

  let chosen = t.rows[0].id;
  function choose(id) {
    chosen = id;
    const r = t.rows.find(row => row.id === id);
    const [lo, hi] = r.interval80MmPerYr;
    const inside = r.observedRateMmPerYr >= lo && r.observedRateMmPerYr <= hi;
    const res = v => `${v - r.observedRateMmPerYr >= 0 ? '+' : ''}${signed(v - r.observedRateMmPerYr)}`;
    detail.innerHTML = `<h2>Station ${r.id}, mm a year</h2><table><tbody>` +
      `<tr><th scope="row">Simulated reading (with noise)</th><td class="num">${r.observedRateMmPerYr.toFixed(2)}</td><td></td></tr>` +
      `<tr><th scope="row">This model</th><td class="num">${r.physicsRateMmPerYr.toFixed(2)}</td><td class="num">${res(r.physicsRateMmPerYr)}</td></tr>` +
      `<tr><th scope="row">Neighbour guess</th><td class="num">${r.idwRateMmPerYr.toFixed(2)}</td><td class="num">${res(r.idwRateMmPerYr)}</td></tr>` +
      `<tr><th scope="row">Likely range (80% interval)</th><td class="num">${lo.toFixed(2)} to ${hi.toFixed(2)}</td><td>${inside ? 'inside' : 'outside'}</td></tr>` +
      '</tbody></table><p>The second number is how far off each guess was. Plus means too high, minus too low.</p>';
    svg.querySelectorAll('.held').forEach(g => g.classList.toggle('on', g.dataset.id === id));
  }
  svg.addEventListener('click', e => { const g = e.target.closest('.held'); if (g) choose(g.dataset.id); });
  svg.addEventListener('keydown', e => {
    const g = e.target.closest('.held');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); choose(g.dataset.id); }
  });
  const stepStation = by => {
    const i = t.rows.findIndex(r => r.id === chosen);
    choose(t.rows[(i + by + t.rows.length) % t.rows.length].id);
  };

  root.append(h('section', { class: 'proof' },
    h('h1', {}, 'Knowing the past helps predict what sinks next'),
    h('p', { class: 'intro' }, 'Made-up places were pumped, left to recover, then pumped again. Each method guessed how fast the land sinks the second time. ' +
      `We repeated it ${past.seeds} times.`),
    h('div', { class: 'bars', html:
      figure('Typical miss in each of 20 runs, by method', runChart(past)) +
      `<p>The model with memory typically missed by <b>${mm('memory')} mm a year</b>; with memory switched off, ${mm('noMemory')}. ` +
      `Against a simple formula that was also told the old low (${mm('oldLowFormula')}) it won ${past.methods.oldLowFormula.memoryWins} of ${past.seeds} runs, so that race is closer.</p>` +
      '<p><b>Simulated:</b> the true values come from the model’s own equations, so this is not accuracy on real ground. ' +
      'It also loses its edge if clay drains much more slowly than assumed.</p>' }),
    more('More limits of this test', h('div', { class: 'bars', html:
      `<p>Guessing the average of the fitting places scores ${mm('average')}, better than the nearby-station guess, so that row is a weak yardstick. ` +
      'And the model assumes a 2-year drainage delay: when the true delay is about 8 years the simple formula beats it, and at about 16 years switching memory off does better too.</p>' })),
    h('h2', { class: 'second' }, 'First test: steady pumping, where the past does not matter'),
    h('p', { class: 'intro' }, `${t.holdoutCount} hidden made-up stations. The model beats guessing from neighbours and only ties a one-line formula.`),
    h('div', { class: 'bars', html:
      '<ul class="legend center">' + key('ink', `This model, typical miss ${t.text.phys}`) + key('ring', `One-line formula, ${t.text.lin}`) +
      key('tan', `Neighbour guess ${cite(7)}, ${t.text.idw}`) + '</ul>' +
      figure('Miss at each of the 12 hidden stations, by method', stationChart(t.rows)) +
      `<p>Each row is one hidden station; closer to zero is better. Overall the model misses by <b>${t.lowerPct}% less</b> than the neighbour guess (the measure is RMSE).</p>` }),
    more('Station map, every error, and how the test was run',
    h('div', { class: 'field-row' }, h('div', { class: 'field' }, svg,
      h('p', { class: 'key' }, 'A made-up map. The model learned from the circles and was tested on the squares. Pick a square.')), detail),
    h('div', { class: 'table', html:
      '<table><caption>All the errors, mm a year</caption><thead><tr><th></th><th scope="col">Typical miss<br>(RMSE)</th><th scope="col">Average miss<br>(MAE)</th><th scope="col">Leans<br>(bias)</th></tr></thead><tbody>' +
      row('This model', t.physics) + row('Neighbour guess', t.idwBaseline) + row('One-line formula', t.linearBaseline) +
      '</tbody></table>' +
      `<p><b>It leans low:</b> it predicts low by ${Math.abs(t.physics.biasMmPerYr).toFixed(2)} mm/yr on average, ` +
      `against ${Math.abs(t.idwBaseline.biasMmPerYr).toFixed(2)} for the neighbour guess.</p>` +
      `<p><b>A one-line formula (water drop × clay thickness) does as well (${t.text.lin}).</b> So the win comes from knowing the pumping ` +
      'and clay thickness. This first test does not check the clay memory; the one above does.</p>' +
      `<p>The likely range (80% interval) held the simulated reading at ${t.covered} of ${t.holdoutCount} hidden stations, but it was typically ${t.text.width} mm a year wide. ` +
      'That is wide, so this proves little.</p>' }),
    h('div', { class: 'protocol', html:
      '<details><summary>How the test was run</summary><ul>' +
      `<li>${t.config.stationCount} made-up stations; the model learned from ${t.calibrationCount}. They sink ${Math.min(...t.rows.map(r => r.observedRateMmPerYr)).toFixed(0)} to ${Math.max(...t.rows.map(r => r.observedRateMmPerYr)).toFixed(0)} mm a year.</li>` +
      `<li>Seed <span class="num">${t.config.seed}</span>, seeded Fisher–Yates split, so every browser gets the same stations.</li>` +
      `<li>Simulated observation noise ${t.config.noiseSigmaMmPerYr} mm/yr. Rate is measured over the final ${t.config.rateWindowYears} years of a ${t.config.years}-year steady drawdown.</li>` +
      `<li>One scale factor fitted on the calibration stations only: ${t.fittedScale.toFixed(2)} (the truth is near 1.00). Calibration RMSE ${t.calibrationRmseMmPerYr.toFixed(2)} mm/yr.</li>` +
      '<li>Interpolation: inverse distance, power 2, calibration stations only.</li>' +
      '<li>Reproduce with <code>npm run validate</code>.</li>' +
      '<li>The stations and their “observed” rates come from the same equations as the model, so this cannot show accuracy on real ground.</li></ul></details>' })),
  ));
  choose(chosen);

  return {
    keys(e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { stepStation(1); return true; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { stepStation(-1); return true; }
      return false;
    },
    actions: { pause() {} },
    destroy() {},
  };
}

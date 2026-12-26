import { h, more } from '../components/dom.js';
import { loadCycle } from '../lib/scenario.js';
import { REFS, LIMITS, cite } from '../lib/refs.js';

function cycleSvg() {
  const points = loadCycle();
  const x = d => 46 + d * (330 / 15), y = v => 20 + v * (220 / 300);
  let s = '<line x1="46" y1="20" x2="388" y2="20" stroke="#17130f" stroke-width="2"/><line x1="46" y1="20" x2="46" y2="250" stroke="#17130f" stroke-width="2"/>';
  for (const d of [5, 10, 15]) s += `<text x="${x(d)}" y="14" text-anchor="middle" font-size="15" class="num">${d}</text>`;
  for (const v of [100, 200, 300]) s += `<text x="41" y="${y(v) + 5}" text-anchor="end" font-size="15" class="num">${v}</text>`;
  s += '<text x="386" y="36" text-anchor="end" font-size="15">water down, m</text><text x="52" y="258" font-size="15">compaction, mm</text>';
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const virgin = b.inelasticMm > a.inelasticMm + 1e-9;
    s += `<line x1="${x(a.drawdownM)}" y1="${y(a.mm)}" x2="${x(b.drawdownM)}" y2="${y(b.mm)}" stroke="${virgin ? '#b23a1e' : '#1d5fae'}" stroke-width="4" stroke-linecap="round"/>`;
  }
  return s;
}

export function methodPage(root, app, options = {}) {
  const refusal = h('div', { class: 'refusal', role: 'alert', hidden: true, html:
    '<h2>No. This app will not forecast real Houston.</h2>' +
    '<p>It holds no real station data and has never been scored on any. The simulated stations are not places.</p>' +
    `<p>The Houston figures here are cited history ${cite(5)}${cite(6)}, not inputs to the model.</p>` +
    '<p>What it would take: the same calibrate-then-hold-out test on real extensometer or GNSS rates, with the error published whichever way it falls.</p>' });
  const ask = () => { refusal.hidden = false; refusal.scrollIntoView({ block: 'nearest' }); };

  const diagram = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  diagram.setAttribute('viewBox', '0 0 400 264');
  diagram.setAttribute('role', 'img');
  diagram.setAttribute('aria-label', 'Compaction against water drawdown for a down, up, further down cycle. Steep rust segments are permanent; shallow blue segments are elastic.');
  diagram.innerHTML = cycleSvg();

  root.append(h('section', { class: 'method' },
    h('h1', {}, 'How it works, and what it cannot do'),
    h('p', { class: 'intro' }, 'Water drains out of buried clay and the clay squeezes. Squeeze it harder than ever before and it stays squeezed.'),
    h('div', { class: 'action' }, h('button', { class: 'primary', id: 'ask', onclick: ask }, 'Forecast real Houston subsidence')),
    refusal,
    h('h2', {}, 'What was left out'),
    h('ul', {}, LIMITS.map(l => h('li', {}, l))),
    more('The equations', h('div', { class: 'model' },
      h('div', { class: 'equations', html:
        '<p class="eq">dh<sub>i</sub>/dt = (h − h<sub>i</sub>) / τ</p><p>Pressure inside the clay catches up with the aquifer slowly. Updated exactly each step.</p>' +
        '<p class="eq water">h<sub>i</sub> ≥ h<sub>pc</sub>: dS = −S<sub>se</sub> b dh<sub>i</sub></p><p>Above the old low: elastic, recoverable.</p>' +
        '<p class="eq scar">h<sub>i</sub> &lt; h<sub>pc</sub>: dS = −S<sub>sv</sub> b dh<sub>i</sub></p><p>Below it: inelastic, permanent, and h<sub>pc</sub> moves down with it. A step that crosses is split at the line.</p>' +
        '<p>Defaults: b = 100 m, S<sub>se</sub> = 2×10⁻⁵ /m, S<sub>sv</sub> = 2×10⁻⁴ /m, τ = 2 yr. So 1 m of first-time drawdown is 20 mm.</p>' +
        `<p>A reduced-order implementation of the MODFLOW SUB formulation (USGS OFR 2003-233) ${cite(1)}, with the split at the previous minimum head ${cite(2)}. The single-τ delay is our own simplification.</p>` }),
      h('figure', {}, diagram, h('figcaption', {}, 'Down 10 m, back up 7, then down to 15. Computed by the same function as every picture here.')))),
    more('Where the soil numbers come from', h('div', { html:
      '<table><thead><tr><th scope="col">Setting</th><th scope="col">Value used</th><th scope="col">Basis</th></tr></thead><tbody>' +
      `<tr><th scope="row">Permanent vs springy squeeze</th><td>10 times</td><td>Assumed. Well below the 100 to 1,000 times reported for Houston storage ${cite(8)}</td></tr>` +
      '<tr><th scope="row">Springy storage</th><td>2×10⁻⁵ /m</td><td>Assumed</td></tr>' +
      '<tr><th scope="row">Permanent storage</th><td>2×10⁻⁴ /m</td><td>Assumed</td></tr>' +
      '<tr><th scope="row">Clay thickness</th><td>100 m</td><td>Assumed</td></tr>' +
      '<tr><th scope="row">Drainage delay</th><td>2 years</td><td>Assumed. Real delays can run to decades ' + cite(8) + '</td></tr>' +
      '</tbody></table>' +
      '<p>A larger ratio would make crossing the old low matter even more.</p>' })),
    more('Context, next steps and other tools',
    h('p', { html: `The USGS Houston record warns against extrapolating a compaction rate from one extensometer to a neighbouring area ${cite(6)}. ` +
      `Groundwater extraction drives subsidence by compacting aquifer systems ${cite(4)}.` }),
    h('p', { html: `Next step, not in this build: couple the scenario layer to a CSUB-class model ${cite(3)}, and run the held-out test on real rates.` }),
    h('p', { html: 'Other tools: the Texas <a href="https://ckan.tacc.utexas.edu/dataset/groundwatergo-pod-app">SUBSIDE app</a> shows satellite-measured ground movement and a screening risk score. This is not a replacement; it is for seeing why past pumping matters.' })),
    h('h2', {}, 'Who and what built it'),
    h('p', {}, 'AI disclosure: the first version of the model, tests and text was built with Muse. GPT gave concept input on the earth-block picture. ' +
      'Claude Code built this interface, the scenario layer, the added tests and documentation. The method lineage is the author’s earlier TerraGauge Houston subsidence project; this code is new for the event.'),
    more('References',
    h('ol', { class: 'refs' }, REFS.map(r => h('li', { id: `ref-${r.n}`, tabindex: '-1' },
      `${r.text} `, r.urls.flatMap(u => [h('a', { href: u, rel: 'noreferrer' }, u), ' ']))))),
  ));

  if (options.ref) requestAnimationFrame(() => {
    const target = root.querySelector(`#ref-${options.ref}`);
    if (target) target.closest('details').open = true;
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
  });

  return {
    keys(e) { if (e.key === ' ') { ask(); return true; } return false; },
    actions: { refuse: ask, pause() {} },
    destroy() {},
  };
}

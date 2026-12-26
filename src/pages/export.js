import { h, mm } from '../components/dom.js';
import { createChart, niceMax, thin } from '../components/chart.js';
import { MARK } from '../components/mark.js';
import { buildReport, toCsv } from '../lib/report.js';

const LABELS = {
  drawdown_rate_m_per_yr: 'Water level falls (m a year)', drawdown_years: 'for (years)',
  recovery_rate_m_per_yr: 'Then rises (m a year)', recovery_years: 'for (years)',
  earlier_low_m: 'Lowest water the clay had before (m down)', thickness_m: 'Clay thickness (m)',
  elastic_storage_per_m: 'Springy squeeze, elastic storage (1/m)', inelastic_storage_per_m: 'Permanent squeeze, inelastic storage (1/m)',
  tau_years: 'Drainage delay (years)', time_step_years: 'Time step (years)',
};

function download(name, type, body) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPage(root, app) {
  const { params, scenario } = app.store.get();
  const report = buildReport(params, scenario);
  const r = report.result_at_end, u = report.uncertainty_at_end, v = report.twin_validation;
  const chart = createChart('Sinking over time, with the range of soil guesses', {
    y: 'Millimetres the land has sunk', x: 'Years from start',
    legend: [['Total sinking', '#17130f'], ['Permanent part', '#b23a1e'], ['8 in 10 guesses', '#cfc8b8', 'fill']],
  });

  const table = (caption, rows) => `<table><caption>${caption}</caption><tbody>${rows.map(([k, val]) =>
    `<tr><th scope="row">${k}</th><td class="num">${val}</td></tr>`).join('')}</tbody></table>`;

  root.append(h('section', { class: 'export' },
    h('h1', { class: 'screen-only' }, 'Save your results'),
    h('div', { class: 'transport screen-only' },
      h('button', { class: 'primary', id: 'print', onclick: () => window.print() }, 'Print or save as PDF'),
      h('button', { id: 'json', onclick: () => download('compactionlab-scenario.json', 'application/json', JSON.stringify(report, null, 2)) }, 'Download JSON'),
      h('button', { id: 'csv', onclick: () => download('compactionlab-scenario.csv', 'text/csv', toCsv(report)) }, 'Download CSV')),
    h('p', { class: 'screen-only key' }, 'This report follows the settings you chose on the other pages.'),
    h('article', { class: 'report' },
      h('header', { html: `${MARK}<div><h2>${report.title}</h2><p><b>${report.label}</b></p></div>` }),
      h('p', { class: 'headline', html:
        `After ${r.year} years the ground is <b class="num">${mm(r.total_mm)}</b> lower. ` +
        `<b class="num scar">${mm(r.permanent_mm)}</b> of that would stay even if the water came all the way back ` +
        `(${Math.round(r.permanent_fraction * 100)}%).` }),
      chart.el,
      h('div', { class: 'tables', html:
        table('Inputs', Object.entries(report.inputs).map(([k, val]) => [LABELS[k], val])) +
        table(`Results at year ${r.year}, mm`, [
          ['Total sinking', r.total_mm], ['Would come back', r.would_rebound_mm], ['Permanent', r.permanent_mm],
          ['Share that is permanent (0 to 1)', r.permanent_fraction], ['Running total, springy (negative is rebound)', r.model_ledger_elastic_mm],
          ['Running total, squeeze below the old low', r.model_ledger_inelastic_mm],
          ['Total: low / middle / high guess', `${u.total_mm.p10} / ${u.total_mm.p50} / ${u.total_mm.p90}`],
          ['Permanent: low / middle / high guess', `${u.permanent_mm.p10} / ${u.permanent_mm.p50} / ${u.permanent_mm.p90}`],
        ]) +
        table('Twin validation (simulated)', [
          ['Made-up stations: learned from / tested on', `${v.calibration_stations} / ${v.held_out_stations}`],
          ['Model typical miss (RMSE), mm/yr', v.physics_rmse_mm_per_yr], ['Neighbour guess typical miss, mm/yr', v.naive_idw_rmse_mm_per_yr],
          ['One-line formula typical miss, mm/yr', v.straight_line_rmse_mm_per_yr],
          ['Likely range held the true value', v.interval80_covered], ['Typical width of that range, mm/yr (wide)', v.interval80_median_width_mm_per_yr],
        ]) }),
      h('h3', {}, 'Limitations'),
      h('ul', {}, report.limitations.map(l => h('li', {}, l))),
      h('h3', {}, 'Sources'),
      h('ul', { class: 'refs' }, report.references.map(s => h('li', {}, `[${s.n}] ${s.text} `, h('a', { href: s.url }, s.url)))),
      h('p', { class: 'key' }, `Ensemble seed ${u.seed}, ${u.members} draws, parameter uncertainty only. Twin seed ${v.seed}. Generated ${report.generated}.`),
    ),
  ));

  const s = report.series, x = thin(s.map(p => p.year), 1 / 12).y, pick = k => thin(s.map(p => p[k]), 1 / 12).y;
  chart.draw({
    xMax: r.year, yMax: niceMax(Math.max(...s.map(p => p.p90_total_mm), 1)), down: true, xLabel: 'years', yLabel: 'mm',
    bands: [{ x, lo: pick('p10_total_mm'), hi: pick('p90_total_mm'), color: '#17130f', opacity: 0.2 }],
    series: [{ x, y: pick('total_mm'), color: '#17130f' }, { x, y: pick('permanent_mm'), color: '#b23a1e' }],
  });

  return { keys: () => false, actions: { pause() {} }, destroy: () => chart.destroy() };
}

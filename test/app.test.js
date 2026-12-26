import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bundle, SOURCES } from '../scripts/build.mjs';
import { buildReport, toCsv } from '../src/lib/report.js';
import { twin, anchor } from '../src/lib/twin.js';
import { runMemoryTest } from '../src/memorytest.js';
import { restore, initialState } from '../src/store.js';
import { DEFAULT_SCENARIO, defaultParams } from '../src/lib/scenario.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const list = dir => readdirSync(new URL('../' + dir, import.meta.url), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
const app = list('src').filter(p => p.endsWith('.js') || p.endsWith('.css'));
const docs = ['README.md', 'writeup.md', 'docs/DEVPOST_DRAFT.md', 'docs/DEMO_SCRIPT.md'];

test('app.classic.js matches the modules (run: npm run build)', () => {
  assert.equal(read('app.classic.js'), bundle());
  assert.doesNotThrow(() => new Function(bundle()));
  assert.deepEqual(app.filter(p => p.endsWith('.js')).sort(), [...SOURCES].sort(), 'every module is bundled');
});

test('the fact card numbers are what the code computes', () => {
  const t = twin();
  assert.deepEqual([t.config.stationCount, t.calibrationCount, t.holdoutCount, t.config.seed], [40, 28, 12, 20261222]);
  assert.deepEqual([t.text.phys, t.text.idw, t.lowerPct], ['2.35', '4.19', 44]);
  assert.deepEqual([t.physics.maeMmPerYr, t.idwBaseline.maeMmPerYr].map(v => v.toFixed(2)), ['1.88', '3.53']);
  assert.deepEqual([t.physics.biasMmPerYr, t.idwBaseline.biasMmPerYr].map(v => v.toFixed(2)), ['-1.40', '-1.23']);
  assert.deepEqual([t.fittedScale.toFixed(2), t.calibrationRmseMmPerYr.toFixed(2), t.text.width, t.covered], ['0.96', '2.36', '12.5', 12]);
  assert.equal(t.stations.filter(s => s.held).length, 12);
  assert.ok(anchor().includes('2.35 vs 4.19 mm/yr') && anchor().includes('simulated twin, labeled as such'));
});

test('the memory test reports what the code computes', () => {
  const m = runMemoryTest().methods;
  assert.deepEqual(['memory', 'oldLowFormula', 'noMemory', 'oneLine', 'neighbour'].map(k => m[k].median.toFixed(2)), ['3.68', '4.30', '9.45', '9.74', '16.65']);
  assert.equal(m.oldLowFormula.memoryWins, 14);
});

test('documents carry the same anchor numbers, the label, and no retired claims', () => {
  for (const path of docs) {
    const text = read(path);
    assert.ok(/simulated twin/i.test(text), `${path}: label`);
    for (const banned of [/2\.53/, /5\.74/, /\b56\s?%/, /validated on Houston/i, /predicts Houston/i, /HoustonNet/i, /InSAR shows/i, /cm\/y/i]) {
      assert.ok(!banned.test(text), `${path}: ${banned}`);
    }
  }
  for (const path of ['README.md', 'docs/DEVPOST_DRAFT.md']) {
    const text = read(path);
    assert.ok(text.includes('2.35') && text.includes('4.19') && text.includes('12.5') && text.includes('2.34'), path);
  }
});

test('the report carries the scenario, the label, both sources and every time step', () => {
  const report = buildReport(defaultParams(), { ...DEFAULT_SCENARIO, rate: 0.4 }, new Date('2026-12-25T00:00:00Z'));
  assert.equal(report.inputs.drawdown_rate_m_per_yr, 0.4);
  assert.match(report.label, /No real Houston data/);
  assert.deepEqual(report.references.map(r => r.n), [1, 5]);
  assert.equal(report.series.length, 30 * 12 + 1);
  const r = report.result_at_end;
  assert.ok(Math.abs(r.would_rebound_mm + r.permanent_mm - r.total_mm) < 0.02);
  const rows = toCsv(report).trim().split('\n').filter(l => !l.startsWith('#'));
  assert.equal(rows.length, report.series.length + 1);
  assert.equal(rows[1].split(',').length, rows[0].split(',').length);
});

test('saved state is only trusted within the control ranges', () => {
  assert.deepEqual(restore(null), initialState());
  const s = restore({ scenario: { rate: 99, pumpYears: 'x' }, params: { inelasticStoragePerM: 1e-5, elasticStoragePerM: 5e-5 }, year: -4 });
  assert.equal(s.scenario.rate, 1.5);
  assert.equal(s.scenario.pumpYears, DEFAULT_SCENARIO.pumpYears);
  assert.deepEqual(s.params, defaultParams(), 'soil the model would refuse is dropped');
  assert.equal(s.year, 0);
});

test('offline and on-palette: nothing from another host, no banned styling', () => {
  const html = read('index.html');
  assert.ok(!/(src|href)="https?:[^"]+\.(js|css|woff2?|png|jpg)"/.test(html));
  assert.ok(html.includes('Simulated twin — no real Houston data.'));
  const css = app.filter(p => p.endsWith('.css')).map(read).join('\n');
  for (const banned of ['gradient', 'box-shadow', 'text-shadow', 'backdrop-filter', 'blur(', 'uppercase', 'letter-spacing', '@import', 'url(']) {
    assert.ok(!css.includes(banned), banned);
  }
  const code = app.filter(p => p.endsWith('.js')).map(read).join('\n');
  assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(code));
  assert.ok(!html.includes('•') && !html.includes('·') && !html.includes('<footer'));
});

test('memory test limits: a slower true delay than assumed removes the win', () => {
  const at = f => runMemoryTest(undefined, f).methods;
  const x1 = at(1), x4 = at(4), x8 = at(8);
  assert.ok(x1.average.median < x1.neighbour.median);
  assert.ok(x4.oldLowFormula.median < x4.memory.median);
  assert.ok(x8.noMemory.median < x8.memory.median);
});

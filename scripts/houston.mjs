// Real Houston test. Rule fixed beforehand in docs/REAL_DATA_PROTOCOL.md.
import fs from 'node:fs';
import { simulateCompaction } from '../src/compaction.js';

const dir = new URL('../data/houston/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, dir), 'utf8');
const median = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const annual = pairs => { const by = {}; for (const [y, v] of pairs) if (Number.isFinite(v)) (by[y] ??= []).push(v); return new Map(Object.entries(by).map(([y, v]) => [+y, median(v)])); };
const FT = 0.3048, TAUS = [0.25, 0.5, 1, 2, 3, 4, 5, 7, 10, 15, 20, 30];
const rms = v => Math.sqrt(v.reduce((t, x) => t + x * x, 0) / v.length);
const dot = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0);

const tables = fs.readdirSync(dir).filter(f => /^TABLE([2-9]|1\d)_/.test(f));
const sites = read('TABLE1_CompactionSites.txt').trim().split('\n').slice(1).map(l => l.split('\t'))
  .map(p => ({ id: p[0], name: p.at(-1).trim() }));
const KEY = { 'Texas City': 'TexasCity', 'Lake Houston': 'LakeHouston', 'Baytown Shallow': 'BaytownC1', 'Baytown Deep': 'BaytownC2', 'East End': 'EastEnd', 'Johnson Space Center': 'JohnsonSpaceCenter', 'Clear Lake Shallow': 'ClearLakeShallow', 'Clear Lake Deep': 'ClearLakeDeep', 'Fort Bend': 'FortBend' };

const results = [], excluded = [];
for (const s of sites) {
  const file = tables.find(f => f.includes('_' + (KEY[s.name] ?? s.name) + '_'));
  if (!file) { excluded.push([s.name, 'no compaction file']); continue; }
  const comp = annual(read(file).trim().split('\n').slice(1).map(l => l.split('\t')).map(([d, v]) => [+d.split('/')[2], parseFloat(v) * FT * 1000]));
  const depth = annual(JSON.parse(read(`gw_${s.id}.json`)).features.map(f => [+f.properties.time.slice(0, 4), parseFloat(f.properties.value) * FT]));
  const first = Math.max(Math.min(...comp.keys()), Math.min(...depth.keys()));
  const share = (m, a, b) => { let n = 0; for (let y = a; y <= b; y++) n += m.has(y); return b < a ? 0 : n / (b - a + 1); };
  const cover = [share(comp, first, 2000), share(depth, first, 2000), share(comp, 2001, 2023), share(depth, 2001, 2023)];
  if (first > 2000 || Math.min(...cover) < 0.8) { excluded.push([s.name, `coverage ${cover.map(c => c.toFixed(2)).join('/')}, first year ${first}`]); continue; }

  const years = Array.from({ length: 2023 - first + 1 }, (_, i) => first + i);
  const d = years.map(y => {
    if (depth.has(y)) return depth.get(y);
    let a = y, b = y; while (!depth.has(a)) a--; while (!depth.has(b) && b < 2030) b++;
    return depth.get(a) + (depth.get(b) - depth.get(a)) * (y - a) / (b - a);
  });
  const i0 = 2000 - first, head = d.map(v => -v);
  const fitIdx = years.map((y, i) => i).filter(i => years[i] <= 2000 && comp.has(years[i]));
  const testIdx = years.map((y, i) => i).filter(i => years[i] > 2000 && comp.has(years[i]));
  const base = comp.get(years[fitIdx[0]]);
  const y = fitIdx.map(i => comp.get(years[i]) - base);

  // Least squares for two constants; optionally keep 0 <= a <= b (soil rule).
  const two = (A, B, ordered) => {
    const a = fitIdx.map(i => A[i] - A[fitIdx[0]]), b = fitIdx.map(i => B[i] - B[fitIdx[0]]);
    const aa = dot(a, a), bb = dot(b, b), ab = dot(a, b), ay = dot(a, y), by = dot(b, y), det = aa * bb - ab * ab;
    const c = [];
    if (det > 1e-9) c.push([(ay * bb - by * ab) / det, (by * aa - ay * ab) / det]);
    if (ordered) {
      c.push([0, Math.max(0, bb ? by / bb : 0)]);
      const sum = a.map((v, i) => v + b[i]), k = Math.max(0, dot(sum, y) / (dot(sum, sum) || 1)); c.push([k, k]);
    } else if (!c.length) c.push([ay / (aa || 1), 0]);
    const ok = c.filter(([p, q]) => !ordered || (p >= 0 && q >= p));
    return ok.map(([p, q]) => ({ p, q, err: rms(a.map((v, i) => p * v + q * b[i] - y[i])) })).sort((u, v) => u.err - v.err)[0];
  };

  let best;
  for (const tau of TAUS) {
    const r = simulateCompaction(head, 1, { thicknessM: 1, elasticStoragePerM: 1, inelasticStoragePerM: 1, tauYears: tau });
    const f = two(r.elasticMm, r.inelasticMm, true);
    if (!best || f.err < best.err) best = { ...f, tau, pred: r.elasticMm.map((e, i) => f.p * e + f.q * r.inelasticMm[i]) };
  }
  let low = d[0];
  const below = d.map(v => (low = Math.max(low, v)) - d[0]), above = d.map((v, i) => v - d[0] - below[i]);
  const f4 = two(above, below, false);
  const x = fitIdx.map(i => d[i] - d[fitIdx[0]]), k = dot(x, y) / (dot(x, x) || 1);
  const tr = fitIdx.filter(i => years[i] >= 1991);
  const mx = tr.reduce((t, i) => t + years[i], 0) / tr.length, my = tr.reduce((t, i) => t + comp.get(years[i]), 0) / tr.length;
  const slope = tr.reduce((t, i) => t + (years[i] - mx) * (comp.get(years[i]) - my), 0) / tr.reduce((t, i) => t + (years[i] - mx) ** 2, 0);

  const predict = {
    model: i => best.pred[i] - best.pred[i0],
    trend: i => slope * (years[i] - 2000),
    noChange: () => 0,
    oneLine: i => k * (d[i] - d[i0]),
    oldLowFormula: i => f4.p * (above[i] - above[i0]) + f4.q * (below[i] - below[i0]),
  };
  const actual = i => comp.get(years[i]) - comp.get(2000);
  results.push({
    name: s.name, first, last: years[testIdx.at(-1)], tau: best.tau, fitRmse: best.err,
    actualMm: actual(testIdx.at(-1)), waterChangeM: d[testIdx.at(-1)] - d[i0],
    rmse: Object.fromEntries(Object.entries(predict).map(([m, f]) => [m, rms(testIdx.map(i => f(i) - actual(i)))])),
    series: { years, observed: years.map(y2 => comp.has(y2) ? comp.get(y2) - comp.get(2000) : null), model: years.map((_, i) => predict.model(i)), trend: years.map((_, i) => predict.trend(i)), depthM: d },
  });
}

const methods = ['model', 'trend', 'noChange', 'oneLine', 'oldLowFormula'];
const summary = Object.fromEntries(methods.map(m => [m, {
  medianRmseMm: +median(results.map(r => r.rmse[m])).toFixed(1),
  modelWins: results.filter(r => r.rmse.model < r.rmse[m]).length,
}]));
fs.writeFileSync(new URL('results.json', dir), JSON.stringify({ summary, excluded, results }));
console.log('sites', results.length, 'excluded', JSON.stringify(excluded));
console.log(summary);
console.table(results.map(r => ({ site: r.name, from: r.first, tau: r.tau, fit: r.fitRmse.toFixed(0), actual: r.actualMm.toFixed(0), waterM: r.waterChangeM.toFixed(0), ...Object.fromEntries(methods.map(m => [m, +r.rmse[m].toFixed(0)])) })));

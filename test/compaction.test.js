import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateCompaction, scenarioHead, ensemble, percentile, DEFAULT_PARAMS } from '../src/compaction.js';
import { runValidation, idwPredict, rmse } from '../src/validation.js';

const P = { ...DEFAULT_PARAMS, tauYears: 0 }; // no delay unless stated

test('no head change -> no subsidence', () => {
  const r = simulateCompaction([0, 0, 0, 0], 1, P);
  assert.deepEqual(r.subsidenceMm, [0, 0, 0, 0]);
});

test('units: 1 m virgin drawdown at defaults = Ssv*b = 20 mm', () => {
  // Ssv=2e-4 /m, b=100 m -> 0.02 m = 20 mm per metre of head decline.
  const r = simulateCompaction([0, -1], 1, P);
  assert.ok(Math.abs(r.subsidenceMm[1] - 20) < 1e-9, r.subsidenceMm[1]);
  assert.ok(Math.abs(r.inelasticMm[1] - 20) < 1e-9);
});

test('recovery rebounds only elastically; inelastic compaction is permanent', () => {
  // Down 10 m (inelastic 200 mm), back up 10 m: rebound = Sse*b*10 = 20 mm.
  const r = simulateCompaction([0, -10, 0], 1, P);
  assert.ok(Math.abs(r.subsidenceMm[2] - 180) < 1e-9, r.subsidenceMm[2]);
  assert.ok(Math.abs(r.inelasticMm[2] - 200) < 1e-9);
});

test('preconsolidation memory: re-drawdown above historic low is elastic only', () => {
  // 0 -> -10 (inelastic) -> -5 (rebound 10mm) -> -8 (elastic 6mm, no new inelastic)
  const r = simulateCompaction([0, -10, -5, -8], 1, P);
  assert.ok(Math.abs(r.inelasticMm[3] - 200) < 1e-9);
  assert.ok(Math.abs(r.subsidenceMm[3] - 196) < 1e-9, r.subsidenceMm[3]);
  // Exceeding historic low resumes inelastic compaction.
  const r2 = simulateCompaction([0, -10, -5, -12], 1, P);
  assert.ok(Math.abs(r2.inelasticMm[3] - 240) < 1e-9, r2.inelasticMm[3]);
});

test('delayed drainage lags and continues after pumping stops', () => {
  const { headM, dtYears } = scenarioHead({ years: 30, drawdownRateMPerYr: 0.5, drawdownYears: 10 });
  const fast = simulateCompaction(headM, dtYears, { ...DEFAULT_PARAMS, tauYears: 0.01 });
  const slow = simulateCompaction(headM, dtYears, { ...DEFAULT_PARAMS, tauYears: 5 });
  const i10 = Math.round(10 / dtYears);
  assert.ok(slow.subsidenceMm[i10] < fast.subsidenceMm[i10], 'slow drainage subsides less during pumping');
  assert.ok(slow.subsidenceMm.at(-1) > slow.subsidenceMm[i10], 'subsidence continues after head stabilises');
  // Long-run totals converge (same final head, same preconsolidation path approx).
  assert.ok(Math.abs(slow.subsidenceMm.at(-1) - fast.subsidenceMm.at(-1)) / fast.subsidenceMm.at(-1) < 0.05);
});

test('subsidence is monotone under monotone drawdown', () => {
  const { headM, dtYears } = scenarioHead({ years: 20, drawdownRateMPerYr: 0.4, drawdownYears: 20 });
  const r = simulateCompaction(headM, dtYears, DEFAULT_PARAMS);
  for (let i = 1; i < r.subsidenceMm.length; i++) assert.ok(r.subsidenceMm[i] >= r.subsidenceMm[i - 1]);
});

test('invalid parameters are rejected', () => {
  assert.throws(() => simulateCompaction([0, -1], 1, { ...P, thicknessM: -1 }), RangeError);
  assert.throws(() => simulateCompaction([0, -1], 1,
    { ...P, elasticStoragePerM: 1e-3, inelasticStoragePerM: 1e-4 }), RangeError);
  assert.throws(() => simulateCompaction([], 1, P), RangeError);
});

test('percentile endpoints and median', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 0), 1);
  assert.equal(percentile([1, 2, 3, 4, 5], 1), 5);
  assert.equal(percentile([1, 2, 3, 4, 5], 0.5), 3);
});

test('ensemble is seeded/reproducible and ordered p10 <= p50 <= p90', () => {
  const { headM, dtYears } = scenarioHead({ years: 10, drawdownRateMPerYr: 0.5, drawdownYears: 10 });
  const a = ensemble(headM, dtYears, DEFAULT_PARAMS, { members: 50, seed: 7 });
  const b = ensemble(headM, dtYears, DEFAULT_PARAMS, { members: 50, seed: 7 });
  assert.deepEqual(a.p50, b.p50);
  for (let i = 0; i < headM.length; i++) assert.ok(a.p10[i] <= a.p50[i] && a.p50[i] <= a.p90[i]);
  assert.ok(a.p90.at(-1) > a.p10.at(-1), 'uncertainty band has width');
});

test('IDW baseline recovers a constant field exactly', () => {
  const cal = [{ xKm: 0, yKm: 0, observedRateMmPerYr: 7 }, { xKm: 10, yKm: 0, observedRateMmPerYr: 7 }];
  assert.ok(Math.abs(idwPredict(cal, { xKm: 3, yKm: 4 }) - 7) < 1e-12);
  assert.equal(rmse([[1, 1], [2, 2]]), 0);
});

test('VALIDATION (simulated twin): physics beats IDW on held-out stations', () => {
  const r = runValidation();
  assert.equal(r.simulated, true);
  assert.equal(r.calibrationCount + r.holdoutCount, r.config.stationCount);
  assert.ok(r.physics.rmseMmPerYr < r.idwBaseline.rmseMmPerYr,
    `physics ${r.physics.rmseMmPerYr} vs IDW ${r.idwBaseline.rmseMmPerYr} mm/yr`);
  assert.ok(r.fittedScale > 0.5 && r.fittedScale < 2, 'fitted scale near truth (1.0)');
  assert.ok(r.intervalCoverage80 >= 0.5 && r.intervalCoverage80 <= 1);
});

test('validation is deterministic across runs', () => {
  const a = runValidation(), b = runValidation();
  assert.equal(a.physics.rmseMmPerYr, b.physics.rmseMmPerYr);
  assert.equal(a.idwBaseline.rmseMmPerYr, b.idwBaseline.rmseMmPerYr);
});

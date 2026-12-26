import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateCompaction, ensemble, DEFAULT_PARAMS } from '../src/compaction.js';
import {
  DT, DEFAULT_SCENARIO, headSeries, runScenario, runEnsemble, refusalReason,
  memoryRuns, loadCycle, at, permanentFraction,
} from '../src/lib/scenario.js';

const P = { ...DEFAULT_PARAMS };
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('with no earlier low, a scenario is exactly the core simulation', () => {
  const sc = { ...DEFAULT_SCENARIO, priorLowM: 0 };
  const core = simulateCompaction(headSeries(sc), DT, P);
  const run = runScenario(P, sc);
  assert.deepEqual(run.total, core.subsidenceMm);
  assert.deepEqual(run.inelastic, core.inelasticMm);
});

test('refill never lifts the water above where it started', () => {
  const head = headSeries({ ...DEFAULT_SCENARIO, rate: 0.2, pumpYears: 5, refillRate: 1.5, refillYears: 20 });
  assert.equal(Math.max(...head), 0);
});

test('above the earlier low nothing is permanent; the crossing step splits in two', () => {
  const shallow = runScenario(P, { ...DEFAULT_SCENARIO, rate: 0.2, pumpYears: 10, priorLowM: 5 });
  assert.equal(shallow.crossing, null);
  assert.ok(Math.max(...shallow.permanent) < 1e-9);
  const deep = runScenario(P, DEFAULT_SCENARIO);
  const c = deep.crossing;
  assert.ok(c && c.fromM > c.lineM && c.toM < c.lineM);
  close(c.elasticMm, P.elasticStoragePerM * P.thicknessM * (c.fromM - c.lineM) * 1000, 1e-6);
  close(c.inelasticMm, P.inelasticStoragePerM * P.thicknessM * (c.lineM - c.toM) * 1000, 1e-6);
});

test('springy plus permanent is the total, and a long refill leaves only the permanent part', () => {
  const run = runScenario(P, { ...DEFAULT_SCENARIO, refillYears: 30, refillRate: 1.5 });
  const end = at(run, run.years);
  for (let i = 0; i < run.total.length; i += 37) close(run.springy[i] + run.permanent[i], run.total[i], 1e-6);
  close(end.springyMm, 0, 0.1);
  close(end.totalMm, end.permanentMm, 0.1);
  assert.ok(permanentFraction(end) > 0.99);
});

test('ensemble matches the core ensemble when there is no earlier low', () => {
  const sc = { ...DEFAULT_SCENARIO, priorLowM: 0, pumpYears: 5, refillYears: 2 };
  const opts = { members: 40, seed: 7 };
  assert.deepEqual(runEnsemble(P, sc, opts).total.p90, ensemble(headSeries(sc), DT, P, opts).p90);
});

test('the core refuses virgin storage softer than elastic, and the reason is passed on', () => {
  const bad = { ...P, inelasticStoragePerM: 1e-5 };
  assert.match(refusalReason(bad), /inelastic storage must be >= elastic/);
  assert.throws(() => runScenario(bad, DEFAULT_SCENARIO), RangeError);
  assert.equal(refusalReason(P), '');
});

test('same final water level, different history, different permanent subsidence', () => {
  const m = memoryRuns(P, { earlierM: 20, finalM: 10 });
  close(m.deep.head.at(-1), m.mild.head.at(-1));
  assert.ok(m.deep.permanent.at(-1) > 1.5 * m.mild.permanent.at(-1));
  assert.ok(m.finalCostDeepMm < 0.2 * m.finalCostMildMm, 're-pumping above the old low is nearly free');
  const past = memoryRuns(P, { earlierM: 10, finalM: 20 });
  assert.ok(past.finalCostDeepMm > 5 * m.finalCostDeepMm, 'past the old low it costs again');
});

test('load cycle: unload and reload follow the soft slope, virgin loading the steep one', () => {
  const cycle = loadCycle(P);
  close(cycle[20].mm, 200, 1e-6);   // 10 m virgin
  close(cycle[41].mm, 186, 1e-6);   // 7 m back up, 14 mm rebound
  close(cycle.at(-1).mm, 300, 1e-6); // 5 m past the old low
});

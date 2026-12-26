// Scenario layer: turns the shared inputs into model runs. All compaction
// maths comes from src/compaction.js; this file only builds head histories,
// sets the starting memory, and reads results back. No DOM.

import {
  DEFAULT_PARAMS, simulateCompaction, scenarioHead, createState, stepCompaction,
  drainageDecay, ensembleMembers, percentile,
} from '../compaction.js';

export const DT = 1 / 12;
export const ENSEMBLE = Object.freeze({ members: 200, seed: 42 });

export const DEFAULT_SCENARIO = Object.freeze({
  rate: 1,          // m/yr of water-level decline while pumping
  pumpYears: 20,
  refillRate: 1,    // m/yr of recovery once the pump stops
  refillYears: 10,
  priorLowM: 5,     // the clay has felt the water this far down before
});

export const RANGES = Object.freeze({
  rate: [0, 1.5, 0.05], pumpYears: [1, 30, 0.5], refillRate: [0, 1.5, 0.05],
  refillYears: [0, 30, 0.5], priorLowM: [0, 20, 0.5],
  thicknessM: [20, 200, 5], elasticStoragePerM: [0.5e-5, 5e-5, 0.5e-5],
  inelasticStoragePerM: [1e-5, 5e-4, 1e-5], tauYears: [0, 10, 0.25],
});

export const defaultParams = () => ({ ...DEFAULT_PARAMS });

/** Ask the core whether it accepts these parameters. Returns '' or its reason. */
export function refusalReason(params) {
  try {
    simulateCompaction([0, 0], DT, params);
    return '';
  } catch (error) {
    if (error instanceof RangeError) return error.message;
    throw error;
  }
}

/** Aquifer head for a scenario: draw down, then refill no higher than the start. */
export function headSeries(sc) {
  const years = sc.pumpYears + sc.refillYears;
  const { headM } = scenarioHead({
    years, dtYears: DT, drawdownRateMPerYr: sc.rate,
    drawdownYears: sc.pumpYears, recoveryRateMPerYr: sc.refillRate,
  });
  return headM.map(h => Math.min(0, h));
}

/** Water that has not moved yet is head 0, so springy = Sse*b*(-interbed head). */
function walk(headM, params, priorLowM) {
  const state = createState(headM[0]);
  state.preconsolidationHeadM = headM[0] - priorLowM;
  const decay = drainageDecay(DT, params.tauYears);
  const out = {
    head: [], interbed: [], preconsolidation: [], total: [], elastic: [],
    inelastic: [], springy: [], permanent: [], crossing: null,
  };
  for (let i = 0; i < headM.length; i++) {
    if (i) {
      const before = { ...state };
      stepCompaction(state, headM[i], DT, params, decay);
      // The first step that starts above the old low and ends below it.
      const line = before.preconsolidationHeadM;
      if (!out.crossing && before.interbedHeadM > line && state.interbedHeadM < line) {
        out.crossing = {
          index: i, year: i * DT, fromM: before.interbedHeadM, toM: state.interbedHeadM, lineM: line,
          elasticMm: state.elasticMm - before.elasticMm,
          inelasticMm: state.inelasticMm - before.inelasticMm,
        };
      }
    }
    const total = state.elasticMm + state.inelasticMm;
    const springy = params.elasticStoragePerM * params.thicknessM * (headM[0] - state.interbedHeadM) * 1000;
    out.head.push(headM[i]);
    out.interbed.push(state.interbedHeadM);
    out.preconsolidation.push(state.preconsolidationHeadM);
    out.total.push(total);
    out.elastic.push(state.elasticMm);
    out.inelastic.push(state.inelasticMm);
    out.springy.push(springy);
    out.permanent.push(Math.max(0, total - springy)); // what a full refill would leave
  }
  return out;
}

/** One run of the shared scenario. Throws the core's RangeError on bad inputs. */
export function runScenario(params, scenario) {
  const reason = refusalReason(params);
  if (reason) throw new RangeError(reason);
  const run = walk(headSeries(scenario), params, scenario.priorLowM);
  run.years = (run.head.length - 1) * DT;
  return run;
}

/** Values at one time, shaped for the earth block. */
export function at(run, year) {
  const i = Math.max(0, Math.min(run.head.length - 1, Math.round(year / DT)));
  return {
    index: i, year: i * DT, headM: run.head[i], interbedM: run.interbed[i],
    lowM: run.preconsolidation[i], totalMm: run.total[i], elasticMm: run.elastic[i],
    inelasticMm: run.inelastic[i], springyMm: run.springy[i], permanentMm: run.permanent[i],
  };
}

export const permanentFraction = s => (s.totalMm > 0 ? s.permanentMm / s.totalMm : 0);

/** p10, p50, p90 of total and permanent subsidence over the seeded parameter draws. */
export function runEnsemble(params, scenario, { members, seed } = ENSEMBLE) {
  const reason = refusalReason(params);
  if (reason) throw new RangeError(reason);
  const headM = headSeries(scenario);
  const runs = ensembleMembers(params, { members, seed }).map(p => walk(headM, p, scenario.priorLowM));
  const band = key => {
    const out = { p10: [], p50: [], p90: [] };
    for (let i = 0; i < headM.length; i++) {
      const column = runs.map(r => r[key][i]);
      out.p10.push(percentile(column, 0.1));
      out.p50.push(percentile(column, 0.5));
      out.p90.push(percentile(column, 0.9));
    }
    return out;
  };
  return { total: band('total'), permanent: band('permanent'), members, seed };
}

// ---- Memory page: two histories that end at the same water level.

export const MEMORY_YEARS = 46;
export const MEMORY_FINAL_START = 24;

const ramp = (t, t0, t1, from, to) => from + (to - from) * Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));

export function memoryHeads(earlierM, finalM) {
  const steps = Math.round(MEMORY_YEARS / DT);
  const deep = [], mild = [];
  for (let i = 0; i <= steps; i++) {
    const t = i * DT;
    const last = ramp(t, MEMORY_FINAL_START, 34, 0, -finalM);
    deep.push(t <= 10 ? ramp(t, 0, 10, 0, -earlierM) : t <= MEMORY_FINAL_START ? ramp(t, 10, 20, -earlierM, 0) : last);
    mild.push(t <= MEMORY_FINAL_START ? 0 : last);
  }
  return { deep, mild };
}

export function memoryRuns(params, { earlierM, finalM }) {
  const reason = refusalReason(params);
  if (reason) throw new RangeError(reason);
  const heads = memoryHeads(earlierM, finalM);
  const deep = walk(heads.deep, params, 0), mild = walk(heads.mild, params, 0);
  deep.years = mild.years = MEMORY_YEARS;
  const start = Math.round(MEMORY_FINAL_START / DT);
  const cost = run => run.total[run.total.length - 1] - run.total[start];
  return { deep, mild, finalCostDeepMm: cost(deep), finalCostMildMm: cost(mild) };
}

/** Down, up, further down: compaction against drawdown, for the diagram. */
export function loadCycle(params = DEFAULT_PARAMS) {
  const still = { ...params, tauYears: 0 };
  const path = [];
  const leg = (from, to) => {
    for (let k = 0; k <= 20; k++) path.push(from + (to - from) * k / 20);
  };
  leg(0, -10); leg(-10, -3); leg(-3, -10); leg(-10, -15);
  const r = simulateCompaction(path, 1, still);
  return path.map((h, i) => ({ drawdownM: -h, mm: r.subsidenceMm[i], inelasticMm: r.inelasticMm[i] }));
}

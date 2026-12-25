// CompactionLab core — reduced-order 1-D aquifer-system compaction.
// Physics follows the MODFLOW SUB formulation (USGS OFR 2003-233):
// elastic (recoverable) vs inelastic (permanent) compaction of interbeds,
// a preconsolidation-head threshold (the lowest head previously reached),
// and delayed drainage of low-permeability interbeds.
//
// Units throughout: head in metres (m), thickness in metres (m),
// skeletal specific storage in 1/m, compaction/subsidence in millimetres
// (mm), time in years. Subsidence is positive downward.
//
// This module is pure (no DOM, no I/O) so it runs identically in the
// browser and under `node --test`.

/** Deterministic PRNG (mulberry32) so every run is reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_PARAMS = Object.freeze({
  thicknessM: 100,          // compacting interbed thickness b (m)
  elasticStoragePerM: 2e-5, // skeletal elastic specific storage Sse (1/m)
  inelasticStoragePerM: 2e-4, // skeletal inelastic specific storage Ssv (1/m)
  tauYears: 2.0,            // delayed-drainage time constant (yr)
});

function checkParams(p) {
  for (const k of ['thicknessM', 'elasticStoragePerM', 'inelasticStoragePerM', 'tauYears']) {
    if (!Number.isFinite(p[k]) || p[k] < 0) throw new RangeError(`${k} must be a finite number >= 0`);
  }
  if (p.inelasticStoragePerM < p.elasticStoragePerM) {
    throw new RangeError('inelastic storage must be >= elastic storage (virgin compression is softer)');
  }
}

/**
 * Simulate compaction for a head time series.
 * @param {number[]} headM aquifer head at each step (m), evenly spaced
 * @param {number} dtYears step length (yr)
 * @param {object} params see DEFAULT_PARAMS
 * @returns {{subsidenceMm:number[], elasticMm:number[], inelasticMm:number[],
 *            interbedHeadM:number[], preconsolidationHeadM:number[]}}
 *   Cumulative subsidence (mm, +down) split into elastic/inelastic parts.
 *
 * Delayed drainage: interbed head h_i relaxes toward aquifer head h with
 * dh_i/dt = (h - h_i)/tau, integrated exactly per step assuming h is
 * piecewise-linear (here: held at step value, exact exponential update).
 * Compaction increments are driven by changes in h_i:
 *   - while h_i stays at/above the preconsolidation head h_pc, strain is
 *     elastic: dS = -Sse * b * dh_i  (recovery gives rebound, dS < 0)
 *   - the portion of a decline below h_pc is inelastic:
 *     dS = -Ssv * b * dh_i, and h_pc ratchets down to the new minimum.
 */
export function simulateCompaction(headM, dtYears, params = DEFAULT_PARAMS) {
  const p = { ...DEFAULT_PARAMS, ...params };
  checkParams(p);
  if (!Array.isArray(headM) || headM.length === 0) throw new RangeError('headM must be a non-empty array');
  if (!(dtYears > 0)) throw new RangeError('dtYears must be > 0');
  const n = headM.length;
  const subsidenceMm = new Array(n).fill(0);
  const elasticMm = new Array(n).fill(0);
  const inelasticMm = new Array(n).fill(0);
  const interbedHeadM = new Array(n).fill(headM[0]);
  const preconsolidationHeadM = new Array(n).fill(headM[0]);

  let hi = headM[0];        // interbed head (m)
  let hPc = headM[0];       // preconsolidation head (m): lowest hi so far
  let elastic = 0, inelastic = 0; // cumulative mm
  const decay = p.tauYears === 0 ? 0 : Math.exp(-dtYears / p.tauYears);

  for (let i = 1; i < n; i++) {
    const hiPrev = hi;
    // Exact update for dh_i/dt = (h - h_i)/tau with h held at headM[i].
    hi = headM[i] + (hi - headM[i]) * decay;
    const dhi = hi - hiPrev;
    if (dhi < 0) {
      // Decline: split at hPc. Above hPc -> elastic, below -> inelastic.
      const elasticDrop = Math.max(0, hiPrev - Math.max(hi, hPc));
      const inelasticDrop = Math.max(0, Math.min(hiPrev, hPc) - hi);
      elastic += p.elasticStoragePerM * p.thicknessM * elasticDrop * 1000;
      inelastic += p.inelasticStoragePerM * p.thicknessM * inelasticDrop * 1000;
      if (hi < hPc) hPc = hi;
    } else if (dhi > 0) {
      // Recovery is always elastic (rebound), never recovers inelastic.
      elastic -= p.elasticStoragePerM * p.thicknessM * dhi * 1000;
    }
    subsidenceMm[i] = elastic + inelastic;
    elasticMm[i] = elastic;
    inelasticMm[i] = inelastic;
    interbedHeadM[i] = hi;
    preconsolidationHeadM[i] = hPc;
  }
  return { subsidenceMm, elasticMm, inelasticMm, interbedHeadM, preconsolidationHeadM };
}

/** Head series for a drawdown-then-recovery pumping scenario. */
export function scenarioHead({ years = 30, dtYears = 1 / 12, drawdownRateMPerYr = 0.5,
  drawdownYears = 20, recoveryRateMPerYr = 0, initialHeadM = 0 } = {}) {
  const steps = Math.round(years / dtYears);
  const headM = new Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const t = i * dtYears;
    const dd = drawdownRateMPerYr * Math.min(t, drawdownYears);
    const rec = recoveryRateMPerYr * Math.max(0, t - drawdownYears);
    headM[i] = initialHeadM - dd + rec;
  }
  return { headM, dtYears };
}

/** Percentile (linear interpolation) of a numeric array. */
export function percentile(values, q) {
  if (values.length === 0) throw new RangeError('percentile of empty array');
  const s = [...values].sort((a, b) => a - b);
  const idx = q * (s.length - 1);
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/**
 * Parameter-uncertainty ensemble: lognormal perturbations of storage
 * coefficients and thickness, normal perturbation of tau. Seeded.
 * Returns per-step p10/p50/p90 of cumulative subsidence (mm).
 */
export function ensemble(headM, dtYears, params = DEFAULT_PARAMS, { members = 200, seed = 42 } = {}) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const rand = mulberry32(seed);
  const gauss = () => { // Box-Muller
    const u = Math.max(rand(), 1e-12), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const runs = [];
  for (let m = 0; m < members; m++) {
    const fSse = Math.exp(0.35 * gauss());
    const fSsv = Math.exp(0.45 * gauss());
    const mp = {
      thicknessM: p.thicknessM * Math.exp(0.2 * gauss()),
      elasticStoragePerM: p.elasticStoragePerM * fSse,
      inelasticStoragePerM: Math.max(p.inelasticStoragePerM * fSsv, p.elasticStoragePerM * fSse),
      tauYears: Math.max(0.05, p.tauYears * Math.exp(0.5 * gauss())),
    };
    runs.push(simulateCompaction(headM, dtYears, mp).subsidenceMm);
  }
  const n = headM.length;
  const p10 = new Array(n), p50 = new Array(n), p90 = new Array(n);
  for (let i = 0; i < n; i++) {
    const col = runs.map(r => r[i]);
    p10[i] = percentile(col, 0.1); p50[i] = percentile(col, 0.5); p90[i] = percentile(col, 0.9);
  }
  return { p10, p50, p90, members };
}

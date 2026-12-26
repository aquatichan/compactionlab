// Validation: synthetic twin experiment.
//
// IMPORTANT (exact-state claim): we do NOT yet have a verified
// machine-readable table of Houston station subsidence rates, so this
// validation runs on SIMULATED stations generated from known "true"
// parameters plus measurement noise. It proves the estimation pipeline
// (calibrate on a subset -> predict held-out stations -> beat a naive
// spatial-interpolation baseline) and that units/signs are right.
// It does NOT prove accuracy against real Houston observations; that is
// the ceiling work listed in the README. Every number produced here is
// labeled simulated wherever it is displayed.

import { mulberry32, simulateCompaction, scenarioHead, percentile } from './compaction.js';

export const VALIDATION_CONFIG = Object.freeze({
  seed: 20261222,
  stationCount: 40,
  calibrationCount: 28,
  noiseSigmaMmPerYr: 1.5,   // simulated observation noise
  years: 15,
  rateWindowYears: 5,       // rate measured over final 5 years
});

/** Simulated subsidence rate (mm/yr) for one station under steady drawdown. */
export function stationRateMmPerYr({ drawdownRateMPerYr, thicknessM, elasticStoragePerM, inelasticStoragePerM, tauYears }, years = 15, rateWindowYears = 5) {
  const { headM, dtYears } = scenarioHead({ years, dtYears: 0.25, drawdownRateMPerYr, drawdownYears: years });
  const { subsidenceMm } = simulateCompaction(headM, dtYears,
    { thicknessM, elasticStoragePerM, inelasticStoragePerM, tauYears });
  const iEnd = subsidenceMm.length - 1;
  const iStart = Math.round((years - rateWindowYears) / dtYears);
  return (subsidenceMm[iEnd] - subsidenceMm[iStart]) / rateWindowYears;
}

/** Generate simulated stations with known truth. Deterministic given seed.
 * Drawdown, thickness, and storage are smooth spatial fields (pumping
 * centres / geology), as in a real aquifer system — this is what makes
 * spatial interpolation a non-trivial baseline and residual correction
 * meaningful. All values are SIMULATED. */
export function generateSimulatedStations(cfg = VALIDATION_CONFIG) {
  const rand = mulberry32(cfg.seed);
  const gauss = () => {
    const u = Math.max(rand(), 1e-12), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  // Three pumping centres (km) with peak drawdown rates (m/yr).
  const centres = Array.from({ length: 3 }, () => ({
    x: 15 + 50 * rand(), y: 15 + 50 * rand(), peak: 0.35 + 0.45 * rand(), sigmaKm: 14 + 10 * rand(),
  }));
  const bump = (x, y, c) => Math.exp(-((x - c.x) ** 2 + (y - c.y) ** 2) / (2 * c.sigmaKm ** 2));
  const stations = [];
  for (let i = 0; i < cfg.stationCount; i++) {
    const xKm = 80 * rand(), yKm = 80 * rand();
    const drawdown = 0.05 + centres.reduce((a, c) => a + c.peak * bump(xKm, yKm, c), 0);
    const thickness = 70 + 50 * Math.sin(xKm / 28) * Math.cos(yKm / 33) + 30 * bump(xKm, yKm, centres[0]);
    // Smooth log-storage field (geology) + small local variation.
    const logSsvField = 0.30 * Math.sin(xKm / 22 + 1.3) * Math.cos(yKm / 26) + 0.12 * gauss();
    const s = {
      id: `SIM-${String(i + 1).padStart(2, '0')}`,
      xKm, yKm,
      drawdownRateMPerYr: drawdown,
      thicknessM: Math.max(25, thickness),
      trueElasticStoragePerM: 2e-5 * Math.exp(0.7 * logSsvField),
      trueInelasticStoragePerM: 2e-4 * Math.exp(logSsvField),
      trueTauYears: Math.max(0.2, 2 * Math.exp(0.3 * Math.sin(yKm / 30))),
    };
    s.trueRateMmPerYr = stationRateMmPerYr({
      drawdownRateMPerYr: s.drawdownRateMPerYr, thicknessM: s.thicknessM,
      elasticStoragePerM: s.trueElasticStoragePerM,
      inelasticStoragePerM: s.trueInelasticStoragePerM, tauYears: s.trueTauYears,
    }, cfg.years, cfg.rateWindowYears);
    s.observedRateMmPerYr = s.trueRateMmPerYr + cfg.noiseSigmaMmPerYr * gauss();
    stations.push(s);
  }
  return stations;
}

/** Naive baseline: inverse-distance-weighted interpolation of observed rates. */
export function idwPredict(calibration, target, power = 2) {
  let num = 0, den = 0;
  for (const s of calibration) {
    const d2 = (s.xKm - target.xKm) ** 2 + (s.yKm - target.yKm) ** 2;
    if (d2 < 1e-9) return s.observedRateMmPerYr;
    const w = 1 / Math.pow(d2, power / 2);
    num += w * s.observedRateMmPerYr; den += w;
  }
  return num / den;
}

/**
 * Physics predictor: nominal parameters scaled by a single fitted factor
 * on inelastic storage (elastic kept at 1/10 of inelastic), using each
 * station's own drawdown rate and thickness. The scale is fitted by
 * grid search on the calibration stations only — no holdout leakage.
 */
export function physicsPredict(station, scale) {
  return stationRateMmPerYr({
    drawdownRateMPerYr: station.drawdownRateMPerYr,
    thicknessM: station.thicknessM,
    elasticStoragePerM: 0.1 * scale * 2e-4,
    inelasticStoragePerM: scale * 2e-4,
    tauYears: 2.0,
  });
}

export function rmse(pairs) { // pairs: [predicted, observed]
  return Math.sqrt(pairs.reduce((a, [p, o]) => a + (p - o) ** 2, 0) / pairs.length);
}
export function mae(pairs) {
  return pairs.reduce((a, [p, o]) => a + Math.abs(p - o), 0) / pairs.length;
}
export function bias(pairs) {
  return pairs.reduce((a, [p, o]) => a + (p - o), 0) / pairs.length;
}

/**
 * Second baseline, given the same inputs as the physics model:
 * rate = k * drawdown * thickness, with k fitted on calibration stations only.
 */
export function fitLinear(calibration) {
  const x = s => s.drawdownRateMPerYr * s.thicknessM;
  return calibration.reduce((a, s) => a + x(s) * s.observedRateMmPerYr, 0) /
    calibration.reduce((a, s) => a + x(s) ** 2, 0);
}

/** Run the full calibrate/holdout experiment. Deterministic. */
export function runValidation(cfg = VALIDATION_CONFIG) {
  const stations = generateSimulatedStations(cfg);
  // Seeded shuffle -> calibration / holdout split (no leakage: the scale
  // factor and the IDW field see calibration stations only).
  const rand = mulberry32(cfg.seed + 1);
  // Fisher-Yates with the seeded PRNG: a random-comparator sort() is both
  // biased and JS-engine-dependent, which would make the live page numbers
  // differ across browsers from the README numbers.
  const shuffled = [...stations];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const calibration = shuffled.slice(0, cfg.calibrationCount);
  const holdout = shuffled.slice(cfg.calibrationCount);

  // Fit scale on calibration by grid search.
  let bestScale = 1, bestRmse = Infinity;
  for (let scale = 0.3; scale <= 3.001; scale += 0.02) {
    const r = rmse(calibration.map(s => [physicsPredict(s, scale), s.observedRateMmPerYr]));
    if (r < bestRmse) { bestRmse = r; bestScale = scale; }
  }

  const k = fitLinear(calibration);
  const rows = holdout.map(s => ({
    id: s.id,
    xKm: s.xKm, yKm: s.yKm,
    drawdownRateMPerYr: s.drawdownRateMPerYr,
    thicknessM: s.thicknessM,
    observedRateMmPerYr: s.observedRateMmPerYr, // simulated observation
    physicsRateMmPerYr: physicsPredict(s, bestScale),
    idwRateMmPerYr: idwPredict(calibration, s),
    linearRateMmPerYr: k * s.drawdownRateMPerYr * s.thicknessM,
  }));
  const physPairs = rows.map(r => [r.physicsRateMmPerYr, r.observedRateMmPerYr]);
  const idwPairs = rows.map(r => [r.idwRateMmPerYr, r.observedRateMmPerYr]);
  const linPairs = rows.map(r => [r.linearRateMmPerYr, r.observedRateMmPerYr]);
  const physicsCloserCount = rows.filter(r =>
    Math.abs(r.physicsRateMmPerYr - r.observedRateMmPerYr) <
    Math.abs(r.idwRateMmPerYr - r.observedRateMmPerYr)).length;

  // Ensemble interval coverage on holdout: perturb fitted scale lognormally.
  const randE = mulberry32(cfg.seed + 2);
  const gaussE = () => {
    const u = Math.max(randE(), 1e-12), v = randE();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  let covered = 0;
  for (const r of rows) {
    const preds = [];
    for (let m = 0; m < 100; m++) preds.push(physicsPredict(r, bestScale * Math.exp(0.35 * gaussE())));
    const lo = percentile(preds, 0.1), hi = percentile(preds, 0.9);
    r.interval80MmPerYr = [lo, hi];
    if (r.observedRateMmPerYr >= lo && r.observedRateMmPerYr <= hi) covered++;
  }

  return {
    simulated: true,
    config: cfg,
    fittedScale: bestScale,
    calibrationCount: calibration.length,
    holdoutCount: holdout.length,
    calibrationRmseMmPerYr: bestRmse,
    physics: { rmseMmPerYr: rmse(physPairs), maeMmPerYr: mae(physPairs), biasMmPerYr: bias(physPairs) },
    idwBaseline: { rmseMmPerYr: rmse(idwPairs), maeMmPerYr: mae(idwPairs), biasMmPerYr: bias(idwPairs) },
    linearBaseline: { rmseMmPerYr: rmse(linPairs), maeMmPerYr: mae(linPairs), biasMmPerYr: bias(linPairs) },
    physicsCloserCount,
    intervalCoverage80: covered / rows.length,
    medianIntervalWidthMmPerYr: percentile(
      rows.map(r => r.interval80MmPerYr[1] - r.interval80MmPerYr[0]), 0.5),
    rows,
  };
}

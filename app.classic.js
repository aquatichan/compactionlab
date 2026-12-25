// app.classic.js — GENERATED bundle for file:// use (ES modules are blocked
// by CORS when index.html is opened as a local file, which left the chart
// blank with no on-page error; QA 2026-12-22). Source of truth stays
// src/compaction.js + src/validation.js + app.js (tests import those).
// Regenerate: strip import/export lines and concatenate in that order.
'use strict';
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
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULT_PARAMS = Object.freeze({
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
function simulateCompaction(headM, dtYears, params = DEFAULT_PARAMS) {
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
function scenarioHead({ years = 30, dtYears = 1 / 12, drawdownRateMPerYr = 0.5,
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
function percentile(values, q) {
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
function ensemble(headM, dtYears, params = DEFAULT_PARAMS, { members = 200, seed = 42 } = {}) {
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



const VALIDATION_CONFIG = Object.freeze({
  seed: 20261222,
  stationCount: 40,
  calibrationCount: 28,
  noiseSigmaMmPerYr: 1.5,   // simulated observation noise
  years: 15,
  rateWindowYears: 5,       // rate measured over final 5 years
});

/** Simulated subsidence rate (mm/yr) for one station under steady drawdown. */
function stationRateMmPerYr({ drawdownRateMPerYr, thicknessM, elasticStoragePerM, inelasticStoragePerM, tauYears }, years = 15, rateWindowYears = 5) {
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
function generateSimulatedStations(cfg = VALIDATION_CONFIG) {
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
function idwPredict(calibration, target, power = 2) {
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
function physicsPredict(station, scale) {
  return stationRateMmPerYr({
    drawdownRateMPerYr: station.drawdownRateMPerYr,
    thicknessM: station.thicknessM,
    elasticStoragePerM: 0.1 * scale * 2e-4,
    inelasticStoragePerM: scale * 2e-4,
    tauYears: 2.0,
  });
}

function rmse(pairs) { // pairs: [predicted, observed]
  return Math.sqrt(pairs.reduce((a, [p, o]) => a + (p - o) ** 2, 0) / pairs.length);
}
function mae(pairs) {
  return pairs.reduce((a, [p, o]) => a + Math.abs(p - o), 0) / pairs.length;
}
function bias(pairs) {
  return pairs.reduce((a, [p, o]) => a + (p - o), 0) / pairs.length;
}

/** Run the full calibrate/holdout experiment. Deterministic. */
function runValidation(cfg = VALIDATION_CONFIG) {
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

  const rows = holdout.map(s => ({
    id: s.id,
    xKm: s.xKm, yKm: s.yKm,
    drawdownRateMPerYr: s.drawdownRateMPerYr,
    thicknessM: s.thicknessM,
    observedRateMmPerYr: s.observedRateMmPerYr, // simulated observation
    physicsRateMmPerYr: physicsPredict(s, bestScale),
    idwRateMmPerYr: idwPredict(calibration, s),
  }));
  const physPairs = rows.map(r => [r.physicsRateMmPerYr, r.observedRateMmPerYr]);
  const idwPairs = rows.map(r => [r.idwRateMmPerYr, r.observedRateMmPerYr]);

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
    intervalCoverage80: covered / rows.length,
    medianIntervalWidthMmPerYr: percentile(
      rows.map(r => r.interval80MmPerYr[1] - r.interval80MmPerYr[0]), 0.5),
    rows,
  };
}




const $ = id => document.getElementById(id);
const inputs = ['draw', 'years', 'rec', 'thick', 'ssv', 'tau'];

function current() {
  return {
    drawdownRateMPerYr: +$('in-draw').value,
    drawdownYears: +$('in-years').value,
    recoveryRateMPerYr: +$('in-rec').value,
    thicknessM: +$('in-thick').value,
    inelasticStoragePerM: 10 ** (+$('in-ssv').value),
    tauYears: +$('in-tau').value,
  };
}

function render() {
  const c = current();
  $('o-draw').textContent = `${c.drawdownRateMPerYr.toFixed(2)} m/yr`;
  $('o-years').textContent = `${c.drawdownYears} yr`;
  $('o-rec').textContent = `${c.recoveryRateMPerYr.toFixed(2)} m/yr`;
  $('o-thick').textContent = `${c.thicknessM} m`;
  $('o-ssv').textContent = `${c.inelasticStoragePerM.toExponential(1)} /m`;
  $('o-tau').textContent = `${c.tauYears.toFixed(2)} yr`;

  const years = 40;
  const { headM, dtYears } = scenarioHead({ years, drawdownRateMPerYr: c.drawdownRateMPerYr,
    drawdownYears: c.drawdownYears, recoveryRateMPerYr: c.recoveryRateMPerYr });
  const params = { thicknessM: c.thicknessM, inelasticStoragePerM: c.inelasticStoragePerM,
    elasticStoragePerM: c.inelasticStoragePerM / 10, tauYears: c.tauYears };
  const det = simulateCompaction(headM, dtYears, params);
  const ens = ensemble(headM, dtYears, params, { members: 200, seed: 42 });

  const peak = Math.max(...det.subsidenceMm);
  const final = det.subsidenceMm.at(-1);
  const permanent = det.inelasticMm.at(-1);
  $('readout').innerHTML =
    `Peak subsidence <b>${peak.toFixed(0)} mm</b> · after recovery <b>${final.toFixed(0)} mm</b>` +
    `<br>Permanent (inelastic) <b>${permanent.toFixed(0)} mm</b> (${peak ? (100 * permanent / peak).toFixed(0) : 0}% of peak)` +
    `<br>Ensemble final p10–p90: <b>${ens.p10.at(-1).toFixed(0)}–${ens.p90.at(-1).toFixed(0)} mm</b> (simulated projection)`;

  drawChart(years, dtYears, det, ens);
}

function drawChart(years, dt, det, ens) {
  const cv = $('chart'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, pad = { l: 56, r: 14, t: 14, b: 36 };
  ctx.clearRect(0, 0, W, H);
  const ymax = Math.max(10, Math.max(...ens.p90) * 1.1);
  const ymin = Math.min(0, Math.min(...ens.p10) * 1.1, Math.min(...det.subsidenceMm) * 1.1);
  const X = t => pad.l + (W - pad.l - pad.r) * t / years;
  const Y = v => H - pad.b - (H - pad.t - pad.b) * (v - ymin) / (ymax - ymin);
  ctx.strokeStyle = '#2b3745'; ctx.fillStyle = '#9fb0c0'; ctx.font = '12px system-ui';
  for (let g = 0; g <= 4; g++) {
    const v = ymin + (ymax - ymin) * g / 4, y = Y(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
    ctx.fillText(v.toFixed(0), 8, y + 4);
  }
  for (let t = 0; t <= years; t += 10) ctx.fillText(`${t} yr`, X(t) - 12, H - 12);
  ctx.fillText('cumulative subsidence (mm)', pad.l, 12);
  // ensemble band
  ctx.beginPath();
  ens.p90.forEach((v, i) => i ? ctx.lineTo(X(i * dt), Y(v)) : ctx.moveTo(X(0), Y(v)));
  [...ens.p10].reverse().forEach((v, j) => ctx.lineTo(X((ens.p10.length - 1 - j) * dt), Y(v)));
  ctx.closePath(); ctx.fillStyle = 'rgba(76,195,255,.30)'; ctx.fill();
  const line = (series, color, width) => {
    ctx.beginPath();
    series.forEach((v, i) => i ? ctx.lineTo(X(i * dt), Y(v)) : ctx.moveTo(X(0), Y(v)));
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.lineWidth = 1;
  };
  line(det.inelasticMm, '#ff7a7a', 2);
  line(det.subsidenceMm, '#4cc3ff', 2.5);
}

for (const k of inputs) $('in-' + k).addEventListener('input', render);
render();

// Validation panel — same code path as `node --test`, computed live.
const r = runValidation();
$('validation-summary').innerHTML =
  `Held-out RMSE (simulated): physics <b>${r.physics.rmseMmPerYr.toFixed(2)} mm/yr</b> vs ` +
  `IDW baseline <b>${r.idwBaseline.rmseMmPerYr.toFixed(2)} mm/yr</b> ` +
  `(${(100 * (1 - r.physics.rmseMmPerYr / r.idwBaseline.rmseMmPerYr)).toFixed(0)}% lower). ` +
  `MAE ${r.physics.maeMmPerYr.toFixed(2)} vs ${r.idwBaseline.maeMmPerYr.toFixed(2)} mm/yr · ` +
  `bias ${r.physics.biasMmPerYr.toFixed(2)} vs ${r.idwBaseline.biasMmPerYr.toFixed(2)} mm/yr · ` +
  `fitted storage scale ${r.fittedScale.toFixed(2)} (truth 1.00) · ` +
  `80% interval coverage ${(100 * r.intervalCoverage80).toFixed(0)}% of ${r.holdoutCount} held-out stations ` +
  `(median interval width ${r.medianIntervalWidthMmPerYr.toFixed(1)} mm/yr — coverage at that width is a weak claim, stated plainly).`;
$('validation-table').innerHTML =
  '<tr><th>Station (simulated)</th><th>Drawdown m/yr</th><th>Thickness m</th>' +
  '<th>Observed mm/yr</th><th>Physics mm/yr</th><th>IDW mm/yr</th><th>Physics 80% interval</th></tr>' +
  r.rows.map(s => `<tr><td>${s.id}</td><td>${s.drawdownRateMPerYr.toFixed(2)}</td>` +
    `<td>${s.thicknessM.toFixed(0)}</td><td>${s.observedRateMmPerYr.toFixed(1)}</td>` +
    `<td>${s.physicsRateMmPerYr.toFixed(1)}</td><td>${s.idwRateMmPerYr.toFixed(1)}</td>` +
    `<td>${s.interval80MmPerYr[0].toFixed(1)} – ${s.interval80MmPerYr[1].toFixed(1)}</td></tr>`).join('');

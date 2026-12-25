import { simulateCompaction, scenarioHead, ensemble } from './src/compaction.js';
import { runValidation } from './src/validation.js';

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

// The scenario report: everything the report page shows and the downloads carry.
import { runScenario, runEnsemble, at, permanentFraction, DT, ENSEMBLE } from './scenario.js';
import { twin } from './twin.js';
import { REFS, LIMITS } from './refs.js';

const round = (v, places = 2) => Math.round(v * 10 ** places) / 10 ** places || 0;

export function buildReport(params, scenario, now = new Date()) {
  const run = runScenario(params, scenario);
  const bands = runEnsemble(params, scenario);
  const end = at(run, run.years);
  const last = run.total.length - 1;
  const spread = band => ({ p10: round(band.p10[last]), p50: round(band.p50[last]), p90: round(band.p90[last]) });
  const t = twin();
  return {
    title: 'CompactionLab scenario report',
    label: 'Simulated twin. No real Houston data. Not a forecast for any place.',
    generated: now.toISOString(),
    inputs: {
      drawdown_rate_m_per_yr: scenario.rate, drawdown_years: scenario.pumpYears,
      recovery_rate_m_per_yr: scenario.refillRate, recovery_years: scenario.refillYears,
      earlier_low_m: scenario.priorLowM, thickness_m: params.thicknessM,
      elastic_storage_per_m: params.elasticStoragePerM, inelastic_storage_per_m: params.inelasticStoragePerM,
      tau_years: params.tauYears, time_step_years: round(DT, 5),
    },
    result_at_end: {
      year: round(run.years), total_mm: round(end.totalMm), would_rebound_mm: round(end.springyMm),
      permanent_mm: round(end.permanentMm), permanent_fraction: round(permanentFraction(end), 3),
      model_ledger_elastic_mm: round(end.elasticMm), model_ledger_inelastic_mm: round(end.inelasticMm),
    },
    uncertainty_at_end: {
      members: ENSEMBLE.members, seed: ENSEMBLE.seed, scope: 'parameter uncertainty only',
      total_mm: spread(bands.total), permanent_mm: spread(bands.permanent),
    },
    twin_validation: {
      label: 'simulated twin, not real stations', seed: t.config.seed,
      calibration_stations: t.calibrationCount, held_out_stations: t.holdoutCount,
      physics_rmse_mm_per_yr: round(t.physics.rmseMmPerYr), naive_idw_rmse_mm_per_yr: round(t.idwBaseline.rmseMmPerYr),
      straight_line_rmse_mm_per_yr: round(t.linearBaseline.rmseMmPerYr),
      interval80_covered: `${t.covered}/${t.holdoutCount}`, interval80_median_width_mm_per_yr: round(t.medianIntervalWidthMmPerYr, 1),
    },
    limitations: LIMITS,
    references: REFS.filter(r => r.n === 1 || r.n === 5).map(r => ({ n: r.n, text: r.text, url: r.urls[0] })),
    series: run.total.map((total, i) => ({
      year: round(i * DT, 3), water_level_m: round(run.head[i], 3), clay_pressure_head_m: round(run.interbed[i], 3),
      old_low_m: round(run.preconsolidation[i], 3), total_mm: round(total, 3),
      ledger_elastic_mm: round(run.elastic[i], 3), ledger_inelastic_mm: round(run.inelastic[i], 3),
      would_rebound_mm: round(run.springy[i], 3), permanent_mm: round(run.permanent[i], 3),
      p10_total_mm: round(bands.total.p10[i], 3), p50_total_mm: round(bands.total.p50[i], 3), p90_total_mm: round(bands.total.p90[i], 3),
    })),
  };
}

/** CSV with the context in comment lines so the file explains itself. */
export function toCsv(report) {
  const pairs = obj => Object.entries(obj).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('; ');
  const head = Object.keys(report.series[0]);
  return [
    `# ${report.title}`, `# ${report.label}`, `# generated=${report.generated}`,
    `# inputs: ${pairs(report.inputs)}`,
    `# result_at_end: ${pairs(report.result_at_end)}`,
    `# uncertainty_at_end: ${pairs(report.uncertainty_at_end)}`,
    `# twin_validation: ${pairs(report.twin_validation)}`,
    ...report.limitations.map(l => `# limitation: ${l}`),
    ...report.references.map(r => `# [${r.n}] ${r.text} ${r.url}`),
    head.join(','),
    ...report.series.map(row => head.map(k => row[k]).join(',')),
  ].join('\n') + '\n';
}

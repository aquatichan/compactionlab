// The simulated-twin results, computed once per visit by the same function
// `npm run validate` calls.
import { runValidation, generateSimulatedStations } from '../validation.js';
import { runMemoryTest } from '../memorytest.js';

let cache = null;

export function twin() {
  if (cache) return cache;
  const result = runValidation();
  const held = new Set(result.rows.map(r => r.id));
  const stations = generateSimulatedStations().map(s => ({ id: s.id, xKm: s.xKm, yKm: s.yKm, held: held.has(s.id) }));
  const lower = Math.round((1 - result.physics.rmseMmPerYr / result.idwBaseline.rmseMmPerYr) * 100);
  cache = {
    ...result, stations, lowerPct: lower,
    covered: Math.round(result.intervalCoverage80 * result.holdoutCount),
    text: {
      phys: result.physics.rmseMmPerYr.toFixed(2),
      idw: result.idwBaseline.rmseMmPerYr.toFixed(2),
      lin: result.linearBaseline.rmseMmPerYr.toFixed(2),
      width: result.medianIntervalWidthMmPerYr.toFixed(1),
    },
  };
  return cache;
}

let past = null;
export const memoryTest = () => (past ??= runMemoryTest());

/** The one sentence the project stands on. */
export function anchor() {
  const t = twin();
  return `CompactionLab shows when pumping stops being reversible — physics RMSE ${t.text.phys} vs ` +
    `${t.text.idw} mm/yr against naive interpolation on a simulated twin, labeled as such.`;
}

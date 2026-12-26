// Memory test. Setup was written down first in docs/MEMORY_TEST_PROTOCOL.md.
// The true values come from the model's own equations: this shows what memory
// adds in principle, not accuracy on real ground.
import { mulberry32, simulateCompaction, percentile } from './compaction.js';
import { VALIDATION_CONFIG, generateSimulatedStations, idwPredict, rmse } from './validation.js';

export const MEMORY_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => 20261222 + i));
export const MEMORY_METHODS = Object.freeze(['memory', 'noMemory', 'oneLine', 'oldLowFormula', 'neighbour']);

const DT = 0.25, LEG = 10, WINDOW = 5;

/** Water level (m, negative is down) for the three legs: down, recover, move again. */
export function history({ h1, recovered, h2 }) {
  const n = LEG / DT, rest = h1 * (1 - recovered);
  const leg = (from, to) => Array.from({ length: n }, (_, i) => -(from + (to - from) * (i + 1) / n));
  return [0, ...leg(0, h1), ...leg(h1, rest), ...leg(rest, h2)];
}

function lastRate(head, params) {
  const s = simulateCompaction(head, DT, params).subsidenceMm;
  return (s[s.length - 1] - s[s.length - 1 - WINDOW / DT]) / WINDOW;
}

const nominal = s => ({ thicknessM: s.thicknessM, elasticStoragePerM: 2e-5, inelasticStoragePerM: 2e-4, tauYears: 2 });
const dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);

/** delayFactor multiplies only the TRUE drainage delay; every method still assumes 2 years. */
export function runMemoryTrial(seed, delayFactor = 1) {
  const stations = generateSimulatedStations({ ...VALIDATION_CONFIG, seed });
  const rand = mulberry32(seed + 3);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand());
  for (const s of stations) {
    const past = { h1: 30 * rand(), recovered: 0.3 + 0.7 * rand(), h2: 5 + 25 * rand() };
    const head = history(past);
    const truth = lastRate(head, {
      thicknessM: s.thicknessM, elasticStoragePerM: s.trueElasticStoragePerM,
      inelasticStoragePerM: s.trueInelasticStoragePerM, tauYears: delayFactor * s.trueTauYears,
    });
    s.observed = s.observedRateMmPerYr = truth + VALIDATION_CONFIG.noiseSigmaMmPerYr * gauss();
    s.withMemory = lastRate(head, nominal(s));
    s.without = lastRate(head.slice(-(LEG / DT + 1)), nominal(s));
    // Water levels inside the scoring window, split at the earlier low.
    const from = -head[head.length - 1 - WINDOW / DT], to = -head[head.length - 1];
    const drop = (to - from) / WINDOW;
    const below = (Math.max(to, past.h1) - Math.max(from, past.h1)) / WINDOW;
    s.plain = drop * s.thicknessM;
    s.below = below * s.thicknessM;
    s.above = (drop - below) * s.thicknessM;
  }
  const split = mulberry32(seed + 1);
  const shuffled = [...stations];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(split() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const fit = shuffled.slice(0, VALIDATION_CONFIG.calibrationCount);
  const hidden = shuffled.slice(VALIDATION_CONFIG.calibrationCount);
  const col = key => fit.map(s => s[key]);
  const y = col('observed');
  // Compaction is proportional to storage, so each one-constant fit is exact.
  const one = key => dot(col(key), y) / dot(col(key), col(key));
  const scale = one('withMemory'), scaleOff = one('without'), k = one('plain');
  const b = col('below'), a = col('above');
  const det = dot(b, b) * dot(a, a) - dot(a, b) ** 2;
  const kb = (dot(b, y) * dot(a, a) - dot(a, y) * dot(a, b)) / det;
  const ka = (dot(a, y) * dot(b, b) - dot(b, y) * dot(a, b)) / det;
  const predict = {
    memory: s => scale * s.withMemory,
    noMemory: s => scaleOff * s.without,
    oneLine: s => k * s.plain,
    oldLowFormula: s => kb * s.below + ka * s.above,
    neighbour: s => idwPredict(fit, s),
  };
  // Not charted: always guessing the calibration average, a floor for the neighbour guess.
  const mean = y.reduce((a, b) => a + b, 0) / y.length;
  predict.average = () => mean;
  return Object.fromEntries([...MEMORY_METHODS, 'average'].map(m => [m, rmse(hidden.map(s => [predict[m](s), s.observed]))]));
}

export function runMemoryTest(seeds = MEMORY_SEEDS, delayFactor = 1) {
  const trials = seeds.map(seed => runMemoryTrial(seed, delayFactor));
  return {
    simulated: true, seeds: seeds.length,
    methods: Object.fromEntries([...MEMORY_METHODS, 'average'].map(m => {
      const v = trials.map(t => t[m]);
      return [m, {
        median: percentile(v, 0.5), min: Math.min(...v), max: Math.max(...v),
        memoryWins: trials.filter(t => t.memory < t[m]).length, values: v,
      }];
    })),
  };
}

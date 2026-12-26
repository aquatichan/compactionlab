// Shared state. Every page reads and writes this, so a change in the Lab shows
// up in Uncertainty and in the report. Saved to localStorage when it works.

import { DEFAULT_SCENARIO, RANGES, defaultParams, refusalReason } from './lib/scenario.js';

const KEY = 'compactionlab:v1';

export const initialState = () => ({
  scenario: { ...DEFAULT_SCENARIO },
  params: defaultParams(),
  memory: { earlierM: 20, finalM: 10 },
  year: null,      // timeline position; null until someone moves it
  visited: [],
});

const clamp = (value, [min, max], fallback) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

/** Keep only values the controls could have produced. */
export function restore(saved) {
  const state = initialState();
  if (!saved || typeof saved !== 'object') return state;
  for (const key of Object.keys(state.scenario)) {
    state.scenario[key] = clamp(saved.scenario?.[key], RANGES[key], state.scenario[key]);
  }
  const params = { ...state.params };
  for (const key of Object.keys(params)) params[key] = clamp(saved.params?.[key], RANGES[key], params[key]);
  if (!refusalReason(params)) state.params = params;
  for (const key of Object.keys(state.memory)) {
    state.memory[key] = clamp(saved.memory?.[key], [0, 30], state.memory[key]);
  }
  if (Number.isFinite(saved.year)) state.year = Math.max(0, Math.min(60, saved.year));
  if (Array.isArray(saved.visited)) state.visited = saved.visited.filter(v => typeof v === 'string');
  return state;
}

function load() {
  try {
    return restore(JSON.parse(globalThis.localStorage.getItem(KEY)));
  } catch {
    return initialState(); // storage blocked or corrupt: start clean
  }
}

export function createStore() {
  let state = load();
  const listeners = new Set();
  const save = () => {
    try { globalThis.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not persisted */ }
  };
  const emit = () => { save(); listeners.forEach(fn => fn(state)); };
  return {
    get: () => state,
    set(patch) { state = { ...state, ...patch }; emit(); },
    scenario(patch) { this.set({ scenario: { ...state.scenario, ...patch } }); },
    params(patch) { this.set({ params: { ...state.params, ...patch } }); },
    memory(patch) { this.set({ memory: { ...state.memory, ...patch } }); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() { state = { ...initialState(), visited: state.visited }; emit(); },
  };
}

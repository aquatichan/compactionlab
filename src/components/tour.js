// The judge tour: walks the video path by itself. Pause, step, or leave with Esc.
// It works on a copy of the default scenario and puts yours back afterwards.
import { h } from './dom.js';
import { twin } from '../lib/twin.js';
import { initialState } from '../store.js';

function steps() {
  const t = twin();
  return [
    { route: '', seconds: 12, say: 'Pump too much groundwater and the land sinks for good. Everything here is simulated; there is no real Houston data.' },
    { route: '', seconds: 11, say: 'Pull the pump down and the ground sinks. The clay layers are what squeeze.', run: a => a.pumpSweep(9) },
    { route: 'lab', seconds: 12, say: 'The water level falls while the pressure inside the clay lags behind it.', setup: { year: 0 }, run: a => a.playTo(6, 11) },
    { route: 'lab', seconds: 14, say: 'The clay remembers how low the water has been. Cross that line and part of the sinking is permanent: the red.', run: a => a.playTo(20, 11) },
    { route: 'lab', seconds: 14, say: 'Release the pump. The springy part comes back. The red stays.', run: a => a.playTo(30, 11) },
    { route: 'memory', seconds: 19, say: 'Same water level today, different history, different ground. Re-pumping above the old low is nearly free.', run: a => a.playAll(15) },
    { route: 'proof', seconds: 20, say: `In made-up places with a pumping history, knowing that history gives a much smaller miss. On steady pumping the model only ties a one-line formula. None of this is real ground.` },
    { route: 'method', seconds: 7, say: 'Ask it to forecast real Houston and it declines: there is no real station data in this build.', run: a => a.refuse() },
    { route: 'export', seconds: 6, say: 'The scenario leaves the app as a report, JSON and CSV.' },
    { route: '', seconds: 5, say: 'CompactionLab: see how much sinking comes back, and how much never will.' },
  ];
}

export function createTour(app) {
  let list = [], index = -1, timer = 0, saved = null, paused = false;
  const say = h('p', { 'aria-live': 'polite' });
  const count = h('span', { class: 'num' });
  const pause = h('button', { id: 'tour-pause', onclick: () => toggle() }, 'Pause');
  const panel = h('div', { class: 'tour', role: 'region', 'aria-label': 'Judge tour', hidden: true },
    say,
    h('div', { class: 'transport' }, count,
      h('button', { id: 'tour-back', onclick: () => show(Math.max(0, index - 1)) }, 'Back'),
      pause,
      h('button', { id: 'tour-next', onclick: () => next() }, 'Next'),
      h('button', { id: 'tour-end', onclick: () => end() }, 'End tour (Esc)')));
  document.body.append(panel);

  function show(i) {
    index = i;
    const step = list[i];
    paused = false;
    pause.textContent = 'Pause';
    app.page()?.actions?.pause?.();
    if (step.setup) app.store.set(step.setup);
    app.go(step.route, {}, true);
    say.textContent = step.say;
    count.textContent = `${i + 1} of ${list.length}`;
    step.run?.(app.page().actions);
    clearTimeout(timer);
    timer = setTimeout(next, step.seconds * 1000);
    document.body.style.setProperty('--tour-height', `${panel.offsetHeight}px`);
  }
  function next() { if (index + 1 < list.length) show(index + 1); else end(); }
  function toggle() {
    paused = !paused;
    pause.textContent = paused ? 'Resume' : 'Pause';
    if (paused) {
      clearTimeout(timer);
      app.page()?.actions?.pause?.();
    } else {
      // Resume picks the step up again with its full reading time.
      show(index);
    }
  }
  function end() {
    if (index < 0) return;
    clearTimeout(timer);
    app.page()?.actions?.pause?.();
    index = -1;
    panel.hidden = true;
    document.body.classList.remove('touring');
    app.store.set(saved);
    app.go('', {}, true);
  }

  return {
    start() {
      if (index >= 0) return;
      saved = { ...app.store.get() };
      const fresh = initialState();
      app.store.set({ ...fresh, visited: saved.visited });
      list = steps();
      panel.hidden = false;
      document.body.classList.add('touring');
      show(0);
      pause.focus({ preventScroll: true });
    },
    end,
    toggle,
    get active() { return index >= 0; },
  };
}

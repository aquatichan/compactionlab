import { h, mm, player, calm } from '../components/dom.js';
import { createBlock, rulerMax } from '../components/block.js';
import { runScenario, at } from '../lib/scenario.js';
import { twin } from '../lib/twin.js';
import { cite } from '../lib/refs.js';

export function missionPage(root, app) {
  const { store } = app;
  const t = twin();
  const readout = h('p', { class: 'readout', 'aria-live': 'polite' });
  const block = createBlock({
    label: 'Cut block of ground with a pumping well. The ground sinks as you pump; rust red marks sinking that never comes back.',
    pump: {
      get: () => store.get().scenario.rate,
      set: rate => store.scenario({ rate }),
      done: () => open(),
    },
  });
  // With reduced motion there is no playback, so open at the end of pumping.
  const open = () => { store.set({ year: calm() ? null : 0 }); app.go('lab', { autoplay: true }); };

  const draw = () => {
    const { params, scenario } = store.get();
    const run = runScenario(params, scenario);
    const snap = at(run, scenario.pumpYears);
    block.draw(snap, { rate: scenario.rate, max: rulerMax(Math.max(...run.total)) });
    readout.innerHTML = `If the water level falls ${scenario.rate.toFixed(2)} m a year for ${scenario.pumpYears} years, the land ends up ` +
      `<b class="num">${mm(snap.totalMm)}</b> lower. <b class="num scar">${mm(snap.permanentMm)}</b> of that is permanent.`;
  };

  root.append(h('section', { class: 'mission' },
    h('h1', {}, 'Pump too much groundwater and the land sinks for good'),
    h('p', { class: 'intro' }, 'This sinking is called land subsidence. This simulator is for anyone deciding how hard to pump: ' +
      'it shows how much of the sinking would come back if the water returned, and how much never will.'),
    h('p', { class: 'intro first' }, 'Start here: drag the black handle on the well down, then let go.'),
    block.el,
    h('div', { class: 'action' },
      h('button', { class: 'primary', id: 'mission-go', onclick: open }, 'Or play it for me'),
      ),
    readout,
    h('p', { class: 'key score', html:
      `<b>How far to trust it:</b> in a test on ${t.config.stationCount} made-up measuring stations (a “simulated twin” of real ground), ` +
      `the model’s typical miss was <b class="num">${t.text.phys} mm a year</b>, against <b class="num">${t.text.idw}</b> for guessing from nearby stations. ` +
      `A one-line formula with the same inputs did as well (${t.text.lin}). Where past pumping matters, the model does better than that formula in simulation. <a href="#/proof">See both tests</a>.` }),
    h('div', { class: 'who', html:
      '<h2>Who this is for, and what it changes</h2>' +
      '<p>A groundwater planner deciding how far to let water levels fall. The line to watch is the lowest level the clay has had before: ' +
      'above it the sinking is small and comes back, below it most of it stays.</p>' +
      `<p>It matters because lost land height does not return. The Houston-area subsidence district lists damage to homes, roads and pipes, weaker drainage and more flood risk ${cite(9)}. ` +
      `In Baytown the Brownwood neighbourhood sank nearly ten feet and was abandoned ${cite(9)}.</p>` +
      '<p>This is a teaching and discussion tool. It cannot tell you what will happen to a particular house.</p>' }),
    h('aside', { class: 'context', html:
      '<b>Context, not data from this project.</b> USGS reports more than 10 ft of subsidence near Pasadena, Texas, ' +
      `measured over 1906–95, caused mainly by groundwater pumping ${cite(5)}. Pumping less, or putting water ` +
      `back into the aquifer (the water-bearing layer underground), are the fixes ${cite(4)}.` }),
  ));

  const unsubscribe = store.subscribe(draw);
  draw();
  const demo = player(rate => store.scenario({ rate: Math.round(rate * 100) / 100 }));

  return {
    keys(e) {
      const step = { ArrowDown: 0.05, ArrowUp: -0.05 }[e.key];
      if (step !== undefined) {
        store.scenario({ rate: Math.max(0, Math.min(1.5, Math.round((store.get().scenario.rate + step) * 20) / 20)) });
        return true;
      }
      if (e.key === ' ') { open(); return true; }
      return false;
    },
    actions: {
      // Judge tour: sweep the pump from gentle to the default rate.
      pumpSweep(seconds) { demo.play(0.1, 1, 0.9 / seconds); },
      pause() { demo.stop(); },
    },
    destroy() { demo.stop(); unsubscribe(); block.destroy(); },
  };
}

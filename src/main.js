// Router and shell. One page is mounted at a time; all of them share the store.
import { createStore } from './store.js';
import { createTour } from './components/tour.js';
import { MARK } from './components/mark.js';
import { missionPage } from './pages/mission.js';
import { labPage } from './pages/lab.js';
import { memoryPage } from './pages/memory.js';
import { uncertaintyPage } from './pages/uncertainty.js';
import { proofPage } from './pages/proof.js';
import { methodPage } from './pages/method.js';
import { exportPage } from './pages/export.js';

const ROUTES = [
  ['', 'Start', missionPage], ['lab', 'Try it', labPage], ['memory', 'History', memoryPage],
  ['uncertainty', 'What if', uncertaintyPage], ['proof', 'Test', proofPage],
  ['method', 'How it works', methodPage], ['export', 'Report', exportPage],
];

function start() {
  const main = document.getElementById('page');
  const note = document.getElementById('note');
  const nav = document.getElementById('nav');
  const store = createStore();
  let current = null, mounted = false, pending = {};

  const app = {
    store,
    page: () => current,
    /** Change page. `now` renders immediately instead of waiting for hashchange. */
    go(route, options = {}, now = false) {
      pending = options;
      const hash = `#/${route}`;
      if (location.hash !== hash) {
        if (now) { history.pushState(null, '', hash); render(); } else location.hash = hash;
      } else render();
    },
  };
  const tour = createTour(app);

  function render() {
    const name = location.hash.replace(/^#\/?/, '');
    const found = ROUTES.findIndex(r => r[0] === name);
    const index = found < 0 ? 0 : found;
    note.hidden = found >= 0;
    note.textContent = found >= 0 ? '' : `There is no page at #/${name}, so here is the start.`;

    current?.destroy();
    main.replaceChildren();
    const [route, title, page] = ROUTES[index];
    const options = pending;
    pending = {};
    document.title = route ? `${title} | CompactionLab` : 'CompactionLab';
    window.scrollTo(0, 0);
    try {
      current = page(main, app, options);
    } catch (error) {
      main.textContent = `This page failed to load: ${error.message}. Press Reset and try again.`;
      current = { destroy() {} };
    }

    const visited = store.get().visited;
    if (!visited.includes(route || 'mission')) store.set({ visited: [...visited, route || 'mission'] });
    for (const link of nav.querySelectorAll('a')) {
      const own = link.getAttribute('href').slice(2);
      link.classList.toggle('visited', store.get().visited.includes(own || 'mission'));
      if (own === route) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (mounted) main.focus({ preventScroll: true });
    mounted = true;
  }

  document.getElementById('mark').innerHTML = MARK;
  document.getElementById('tour').addEventListener('click', () => tour.start());
  document.getElementById('reset').addEventListener('click', () => {
    tour.end();
    store.reset();
    render();
  });
  document.addEventListener('click', e => {
    const ref = e.target.closest('a[data-ref]');
    if (!ref) return;
    e.preventDefault();
    app.go('method', { ref: ref.dataset.ref });
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (tour.active && e.key === 'Escape') { tour.end(); return; }
    const tag = e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    const number = Number(e.key);
    if (number >= 1 && number <= ROUTES.length) { app.go(ROUTES[number - 1][0]); return; }
    // Focused sliders, buttons and links keep their own keys.
    if (tag === 'INPUT' && e.key !== ' ') return;
    if ((tag === 'BUTTON' || tag === 'A') && (e.key === ' ' || e.key === 'Enter')) return;
    if (tour.active && e.key === ' ') { e.preventDefault(); tour.toggle(); return; }
    if (current?.keys?.(e)) e.preventDefault();
  });
  window.addEventListener('hashchange', render);
  render();
}

start();

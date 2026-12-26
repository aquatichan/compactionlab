// Small DOM helpers shared by the pages.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'html') el.innerHTML = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

/** Secondary material, closed until asked for. */
export const more = (title, ...children) => h('details', { class: 'more' }, h('summary', {}, title), ...children);
export const mm = v => `${Math.round(v + 1e-9)} mm`;
export const metres = v => `${(Math.abs(v) < 0.05 ? 0 : v).toFixed(1).replace('-', '−')} m`;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function slider({ id, label, range, value, format, onInput, hint }) {
  const [min, max, step] = range;
  const out = h('output', { for: id }, format(value));
  const input = h('input', {
    id, type: 'range', min, max, step, value,
    oninput: () => { out.textContent = format(Number(input.value)); onInput(Number(input.value)); },
  });
  input.value = value;
  return {
    el: h('div', { class: 'slider' }, h('label', { for: id }, label), out, input, hint ? h('small', {}, hint) : null),
    input,
    set(v) { if (Number(input.value) !== v) input.value = v; out.textContent = format(v); },
  };
}

/** Call draw(width, height) now and whenever the element changes size. */
export function responsive(el, draw) {
  const run = () => { if (el.clientWidth > 0) draw(el.clientWidth, el.clientHeight); };
  const observer = new ResizeObserver(run);
  observer.observe(el);
  return { redraw: run, destroy: () => observer.disconnect() };
}

/** A play head in years. Calls tick(year) each frame until it reaches the end. */
export function player(tick) {
  let frame = 0, last = 0, year = 0, to = 0, speed = 3, hold = 0;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const step = now => {
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (hold > 0) hold -= seconds;
    else year = Math.min(to, year + seconds * speed);
    frame = year < to ? requestAnimationFrame(step) : 0;
    tick(year, !!frame);
  };
  return {
    play(from, end, yearsPerSecond = 3) {
      stop();
      year = from; to = end; speed = yearsPerSecond; hold = 0;
      if (calm() || from >= end) { tick(end, false); return; }
      last = performance.now();
      frame = requestAnimationFrame(step);
      tick(year, true);
    },
    hold(seconds) { hold = seconds; },
    seek(value) { year = value; },
    stop,
    get playing() { return !!frame; },
    get end() { return to; },
    get speed() { return speed; },
  };
}

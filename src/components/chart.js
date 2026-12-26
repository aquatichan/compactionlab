// A plain line chart: time or depth across, one value up or down.
import { h, responsive } from './dom.js';

const n = v => Math.round(v * 10) / 10;

export function niceMax(value) {
  if (!(value > 0)) return 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 4, 5, 8, 10].map(k => k * unit).find(v => v >= value);
}

/**
 * spec: { xMax, yMax, down, xLabel, yLabel, series:[{x, y, color, width, dash}],
 *         bands:[{x, lo, hi, color, opacity}], areas:[{x, y, color}], marker }
 * x and y are arrays of the same length. `down` puts zero at the top.
 */
export function createChart(title, { x: xTitle = 'Years from start', y: yTitle = '', legend = [] } = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', title);
  const plot = h('div', { class: 'plot' });
  plot.append(svg);
  const caption = h('figcaption', {}, title);
  const keys = h('ul', { class: 'legend' }, legend.map(([label, color, kind = 'line']) =>
    h('li', {}, h('span', { class: `swatch ${kind}`, style: `--c:${color}` }), label)));
  const el = h('figure', { class: 'chart' }, caption, legend.length ? keys : null,
    h('p', { class: 'axis' }, yTitle), plot, h('p', { class: 'axis x' }, xTitle));
  let spec = null;

  const paint = () => {
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!spec || !W) return;
    const left = 44, right = 12, top = 10, bottom = 20;
    const px = x => left + (x / spec.xMax) * (W - left - right);
    const py = y => {
      const f = y / spec.yMax;
      return spec.down ? top + f * (H - top - bottom) : H - bottom - f * (H - top - bottom);
    };
    const path = (x, y) => x.map((v, i) => `${i ? 'L' : 'M'}${n(px(v))} ${n(py(y[i]))}`).join('');
    const back = (x, y) => [...x.keys()].reverse().map(i => `L${n(px(x[i]))} ${n(py(y[i]))}`).join('');
    let s = '';
    for (let k = 0; k <= 4; k++) {
      const v = spec.yMax * k / 4;
      s += `<line x1="${left}" x2="${W - right}" y1="${n(py(v))}" y2="${n(py(v))}" stroke="#17130f" stroke-width="1" opacity="${k ? 0.16 : 0.7}"/>`;
      s += `<text x="${left - 6}" y="${n(py(v) + 4)}" text-anchor="end" font-size="11" class="num">${Number(v.toFixed(1))}</text>`;
    }
    for (let k = 0; k <= 4; k++) {
      const v = spec.xMax * k / 4;
      s += `<text x="${n(px(v))}" y="${H - 4}" text-anchor="${k === 4 ? 'end' : 'middle'}" font-size="11" class="num">${Number(v.toFixed(1))}</text>`;
    }
    for (const a of spec.areas || []) {
      s += `<path d="${path(a.x, a.y)}L${n(px(a.x[a.x.length - 1]))} ${n(py(0))}L${n(px(a.x[0]))} ${n(py(0))}Z" fill="${a.color}" opacity="${a.opacity ?? 1}"/>`;
    }
    for (const b of spec.bands || []) {
      s += `<path d="${path(b.x, b.hi)}${back(b.x, b.lo)}Z" fill="${b.color}" opacity="${b.opacity}"/>`;
    }
    for (const l of spec.series || []) {
      s += `<path d="${path(l.x, l.y)}" fill="none" stroke="${l.color}" stroke-width="${l.width || 2.5}" ` +
        `${l.dash ? `stroke-dasharray="${l.dash}"` : ''} stroke-linejoin="round"/>`;
    }
    if (spec.marker !== undefined) {
      s += `<line x1="${n(px(spec.marker))}" x2="${n(px(spec.marker))}" y1="${top}" y2="${H - bottom}" stroke="#17130f" stroke-width="2"/>`;
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;
  };
  const size = responsive(plot, paint);

  return {
    el,
    draw(next) { spec = next; paint(); },
    title(text) { caption.textContent = text; svg.setAttribute('aria-label', text); },
    destroy: size.destroy,
  };
}

/** Thin a long series so the chart path stays small. */
export function thin(values, dt, every = 6) {
  const x = [], y = [];
  for (let i = 0; i < values.length; i += every) { x.push(i * dt); y.push(values[i]); }
  if ((values.length - 1) % every) { x.push((values.length - 1) * dt); y.push(values[values.length - 1]); }
  return { x, y };
}

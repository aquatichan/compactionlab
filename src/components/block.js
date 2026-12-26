// The earth block: a cut cube of ground with a well in it, drawn from a model
// snapshot. Depths are in pixels; ground movement and water level use separate,
// exaggerated scales, and the ruler on the left reads the ground movement.

import { h, responsive, mm } from './dom.js';

const C = {
  ink: '#17130f', paper: '#efe6d2', sage: '#8a9a74', sageSide: '#6f7f5c', soil: '#6d5138',
  soilSide: '#533d29', clay: '#c4903f', claySide: '#9d7030', grain: '#6e4a16', sand: '#dfcfa6',
  sandSide: '#c0b088', water: '#1d5fae', waterSide: '#154884', rock: '#57504a', rockSide: '#423d38',
  scar: '#b23a1e', scarSide: '#8a2c16', metal: '#8d9499',
};
export const DEEPEST_M = 45; // bottom of the water-level scale

const DROP_SHARE = 0.27; // share of the picture height used by a full ruler

/** Full scale of the mm ruler: 500 unless the scenario needs more. */
export function rulerMax(peakMm) {
  for (let max = 500; ; max *= 2) {
    if (peakMm <= max) return max;
    if (peakMm <= max * 1.5) return max * 1.5;
  }
}

const n = v => Math.round(v * 10) / 10;
const poly = (pts, fill) => `<polygon points="${pts.map(p => `${n(p[0])},${n(p[1])}`).join(' ')}" fill="${fill}"/>`;
const rect = (x, y, w, ht, fill, extra = '') => ht > 0 && w > 0
  ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(ht)}" fill="${fill}" ${extra}/>` : '';
const line = (x1, y1, x2, y2, stroke, width, extra = '') =>
  `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
const text = (x, y, str, size, extra = '', fill = C.ink) =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}" ${extra}>${str}</text>`;

export function blockLayout(W, H) {
  const narrow = W < 560;
  const depth = narrow ? 14 : 36;
  const x0 = narrow ? 40 : 64;
  const x1 = W - depth - (narrow ? 66 : 150);
  const g0 = H * 0.3;
  return {
    W, H, narrow, depth, rise: depth * 0.55, x0, x1, g0,
    pipeX: x0 + (x1 - x0) * 0.66, houseX: x0 + (x1 - x0) * 0.2,
    restY: g0 - H * 0.25, pxPerRate: H * 0.1,
  };
}

/** Push labels apart so none overlap, keeping their order. */
function spread(labels, gap, maxY) {
  labels.sort((a, b) => a.y - b.y);
  labels.forEach((l, i) => { l.at = i ? Math.max(l.y, labels[i - 1].at + gap) : l.y; });
  for (let i = labels.length - 1; i >= 0; i--) {
    labels[i].at = Math.min(labels[i].at, i === labels.length - 1 ? maxY : labels[i + 1].at - gap);
  }
  return labels;
}

export function drawBlock(snap, L, { rate = 0, flow = 0, max = 500, ghost = null, rod = false } = {}) {
  const { W, H, x0, x1, g0, depth, rise, pipeX, houseX, narrow } = L;
  const pxPerMm = (H * DROP_SHARE) / max;
  const drop = snap.totalMm * pxPerMm;
  const perm = snap.permanentMm * pxPerMm;
  const surf = g0 + drop;
  const size = narrow ? 11 : 14;

  // One compacting clay interbed, as in the model. Its top rides down with the
  // ground; the aquifer below it and the rock under that stay put.
  const clayTop = g0 + H * 0.06 + drop;
  const sandTop = g0 + H * 0.39;
  const rockTop = g0 + H * 0.61;
  const bottom = H - 2;
  const yOfHead = head => g0 + H * 0.3 + Math.min(1, -head / DEEPEST_M) * H * 0.3;
  const waterY = yOfHead(snap.headM);
  const lowY = yOfHead(snap.lowM);
  const scar = Math.min(perm, sandTop - clayTop - 3);

  const face = (top, bot, front, side) => rect(x0, top, x1 - x0, bot - top, front) +
    poly([[x1, top], [x1 + depth, top - rise], [x1 + depth, bot - rise], [x1, bot]], side);
  const sand = (top, bot) => {
    const wet = Math.min(bot, Math.max(top, waterY));
    return face(top, wet, C.sand, C.sandSide) + face(wet, bot, C.water, C.waterSide);
  };
  // Clay grains: the same rows, packed closer as the layer thins.
  const grains = (top, bot) => {
    let out = '';
    const step = (bot - top) / 8, pitch = narrow ? 22 : 34;
    for (let r = 1; r <= 7; r++) {
      for (let x = x0 + 8 + (r % 2) * (pitch / 2); x < x1 - 14; x += pitch) {
        out += line(x, top + r * step, x + 9, top + r * step, C.grain, 2.5, 'stroke-linecap="round"');
      }
    }
    return out;
  };

  let s = face(rockTop, bottom, C.rock, C.rockSide);
  s += sand(sandTop, rockTop);
  s += face(clayTop, sandTop, C.clay, C.claySide) + grains(clayTop, sandTop - scar);
  // The scar: the part of the interbed that will never open up again.
  s += face(sandTop - scar, sandTop, C.scar, C.scarSide);
  s += face(surf, clayTop, C.soil, C.soilSide);

  // The space the ground has left, then the surface itself.
  s += rect(x0, g0, x1 - x0, drop, C.ink, 'opacity="0.09"');
  s += poly([[x0, surf], [x0 + depth, surf - rise], [x1 + depth, surf - rise], [x1, surf]], C.sage);
  s += rect(x0, surf, x1 - x0, 4, C.sageSide);
  s += line(x0, g0, x1 + depth, g0, C.ink, 2, 'stroke-dasharray="3 5"');

  // Ruler for the drop, with the drop itself split into the two kinds.
  const rx = x0 - 12;
  s += rect(rx + 3, g0, 8, perm, C.scar);
  s += rect(rx + 3, g0 + perm, 8, drop - perm, C.water);
  s += line(rx, g0, rx, g0 + max * pxPerMm, C.ink, 2);
  for (let k = 0; k <= 4; k++) {
    const y = g0 + (max * k / 4) * pxPerMm;
    s += line(rx - (k % 2 ? 3 : 6), y, rx, y, C.ink, 2);
    if (k % 2 === 0) s += text(rx - 8, y + 4, String(max * k / 4), 11, 'text-anchor="end" class="num"');
  }
  s += text(x0 - 4, g0 + max * pxPerMm + 24, narrow ? 'mm' : 'mm sunk', 11, 'text-anchor="end"');

  // A house riding the surface.
  const u = H / 520;
  s += rect(houseX, surf - 34 * u, 54 * u, 34 * u, C.paper, `stroke="${C.ink}" stroke-width="1.5"`);
  s += poly([[houseX - 8 * u, surf - 34 * u], [houseX + 27 * u, surf - 58 * u], [houseX + 62 * u, surf - 34 * u]], C.ink);
  s += rect(houseX + 22 * u, surf - 17 * u, 11 * u, 17 * u, C.ink);

  // Well casing is anchored deep, so it sticks out further as the ground drops.
  const headTop = g0 - H * 0.055, foot = rockTop - H * 0.04;
  s += rect(pipeX - 7, headTop, 14, foot - headTop, C.ink);
  s += rect(pipeX - 3, headTop, 6, foot - headTop, rate > 0 ? C.water : C.metal);
  if (rate > 0) {
    s += line(pipeX, foot, pipeX, headTop, C.paper, 3, `stroke-dasharray="7 13" stroke-dashoffset="${n(flow % 20)}"`);
    const spout = pipeX + 17 + (narrow ? 30 : 56);
    s += `<path d="M${n(pipeX + 17)} ${n(headTop)} Q ${n(spout)} ${n(headTop)} ${n(spout)} ${n(surf)}" fill="none" ` +
      `stroke="${C.water}" stroke-width="${n(3 + rate * 4)}" stroke-dasharray="11 6" stroke-dashoffset="${n(flow % 17)}"/>`;
  }
  s += rect(pipeX - 17, headTop - 8, 34, 16, C.ink);
  if (rod) s += line(pipeX, L.restY + rate * L.pxPerRate, pipeX, headTop - 8, C.ink, 6);

  // Ghosts: where 8 in 10 parameter draws put the surface (ink) and the scar (rust).
  if (ghost) {
    const [t10, t90] = ghost.total, [p10, p90] = ghost.permanent;
    // Two see-through surfaces, one for each end of the range.
    for (const v of [t10, t90]) {
      const y = g0 + v * pxPerMm;
      s += `<polygon points="${n(x0)},${n(y)} ${n(x0 + depth)},${n(y - rise)} ${n(x1 + depth)},${n(y - rise)} ${n(x1)},${n(y)}" ` +
        `fill="${C.sage}" opacity="0.45" stroke="${C.ink}" stroke-width="2" stroke-dasharray="9 6"/>`;
    }
    const from = sandTop - p90 * pxPerMm;
    s += rect(x0, from, x1 - x0, (p90 - p10) * pxPerMm, C.scar, 'opacity="0.3"');
    for (const v of [p10, p90]) s += line(x0, sandTop - v * pxPerMm, x1, sandTop - v * pxPerMm, C.scar, 2, 'stroke-dasharray="9 6"');
  }

  s += line(x0, waterY, x1 + depth, waterY, C.paper, 3);
  if (snap.lowM < -0.5) {
    s += line(x0, lowY, x1, lowY, C.ink, 3, 'stroke-dasharray="2 6"');
    s += poly([[x1 + 2, lowY], [x1 + 13, lowY - 7], [x1 + 13, lowY + 7]], C.ink);
  }

  const labels = [{ y: g0, t: narrow ? 'start' : 'where it started' }, { y: waterY, t: narrow ? 'water' : 'water level' }];
  if (snap.lowM < -0.5) labels.push({ y: lowY, t: narrow ? 'old low' : 'lowest water yet' });
  if (snap.permanentMm > max * 0.02) labels.push({ y: sandTop - scar / 2, t: narrow ? 'for good' : 'permanent', cls: 'scar' });
  if (ghost) {
    labels.push({ y: g0 + ghost.total[0] * pxPerMm, t: narrow ? 'low' : 'low case' }, { y: g0 + ghost.total[1] * pxPerMm, t: narrow ? 'high' : 'high case' });
  }
  const lx = x1 + depth + 7;
  for (const l of spread(labels, size + 4, H - 6)) {
    s += line(x1 + depth + 1, l.y, lx - 2, l.at, C.ink, 1.5);
    s += text(lx, l.at + size * 0.35, l.t, size,
      l.cls ? 'font-weight="800"' : '', l.cls ? C.scar : C.ink);
  }
  return s;
}

/**
 * A block with an optional draggable pump handle.
 * pump: { get(), set(rate), done(rate) }
 */
export function createBlock({ label, pump = null, compact = false }) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  const el = h('div', { class: compact ? 'block compact' : 'block' });
  el.append(svg);
  let layout = null, snap = null, options = {}, flow = 0;

  const paint = () => {
    if (!layout || !snap) return;
    svg.innerHTML = drawBlock(snap, layout, { ...options, flow });
    el.dataset.totalMm = snap.totalMm.toFixed(2);
    if (!handle) return;
    handle.style.left = `${layout.pipeX}px`;
    handle.style.top = `${layout.restY + options.rate * layout.pxPerRate}px`;
    handle.setAttribute('aria-valuenow', options.rate.toFixed(2));
    handle.setAttribute('aria-valuetext', `${options.rate.toFixed(2)} metres a year. Ground down ${mm(snap.totalMm)}.`);
  };

  let handle = null;
  if (pump) {
    handle = h('div', {
      class: 'handle', role: 'slider', tabindex: '0', 'aria-label': 'Pumping rate, drag down to pump harder',
      'aria-valuemin': '0', 'aria-valuemax': '1.5', 'aria-orientation': 'vertical',
    });
    const clampRate = v => Math.round(Math.max(0, Math.min(1.5, v)) * 20) / 20;
    let start = null;
    handle.addEventListener('pointerdown', e => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      handle.focus({ preventScroll: true });
      start = { y: e.clientY, rate: pump.get() };
    });
    handle.addEventListener('pointermove', e => {
      if (start) pump.set(clampRate(start.rate + (e.clientY - start.y) / layout.pxPerRate));
    });
    const end = () => { if (start) { start = null; pump.done?.(pump.get()); } };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', () => { start = null; });
    handle.addEventListener('keydown', e => {
      const step = { ArrowDown: 0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowLeft: -0.05, PageDown: 0.25, PageUp: -0.25 }[e.key];
      if (step !== undefined) pump.set(clampRate(pump.get() + step));
      else if (e.key === 'Home') pump.set(0);
      else if (e.key === 'End') pump.set(1.5);
      else if (e.key === 'Enter') pump.done?.(pump.get());
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    el.append(handle);
  }

  const size = responsive(el, (W, H) => {
    layout = blockLayout(W, H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    paint();
  });

  return {
    el,
    draw(next, opts = {}) {
      snap = next;
      options = { rate: 0, rod: !!pump, ...opts };
      if (opts.flowing) flow -= 2;
      paint();
    },
    destroy: size.destroy,
  };
}

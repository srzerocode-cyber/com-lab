// Flat drawings beside the model: standoff map, room bar, plug shapes and roof stack. Drawn to scale where a figure is given; plug shapes are enlarged ideas without contact names.
import { BOARDS, EXTRA, FACTORY, PARTS, ROOF, margin, postCheck, stack } from './case.js';
const INK = '#192125', MUTED = '#56646b', WARN = '#c2410c', TEAL = '#0a7872', LINE = '#c9d0d3', SOFT = '#e2f1ef';
const font = (g, px, b = 500) => { g.font = `${b} ${Math.round(px * 1.3)}px "IBM Plex Sans Thai", "Leelawadee UI", sans-serif`; }, clear = (g, w, h) => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.lineCap = 'round'; };
const text = (g, s, x, y, c = INK, a = 'left', px = 18, b = 500) => { font(g, px, b); g.fillStyle = c; g.textAlign = a; g.fillText(s, x, y); };
/** holes: { id: [y, z] } in case mm. Seen from the glass side, so the rear wall is on the left. */
export function drawPosts(g, w, h, s, holes, t) {
  clear(g, w, h); const k = h / 370, X = y => w / 2 - (y - 85) * k, Y = z => h - 14 - (z - 105) * k, B = s.board && BOARDS[s.board], top = 428.5, rear = 207.02;
  g.strokeStyle = LINE; g.lineWidth = 2; g.strokeRect(X(208), Y(474), 272 * k, 363 * k); if (B) { const [hi, wi] = B.size; g.fillStyle = B.rear_connectors ? '#f8e3da' : SOFT; g.strokeStyle = B.rear_connectors ? WARN : TEAL; g.fillRect(X(rear), Y(top), wi * k, hi * k); g.strokeRect(X(rear), Y(top), wi * k, hi * k); }
  const q = B ? postCheck(s.board, s.posts) : { missing: [], stray: [] };
  for (const id of [...FACTORY, ...EXTRA]) { const [y, z] = holes[id], up = FACTORY.includes(id) || s.posts[id], x0 = X(y), y0 = Y(z); g.beginPath(); g.arc(x0, y0, 9, 0, 7); g.fillStyle = up ? q.stray.includes(id) ? WARN : INK : '#ffffff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = q.missing.includes(id) ? WARN : up ? INK : '#8b979c'; g.stroke(); if (B?.holes.includes(id)) { g.beginPath(); g.arc(x0, y0, 14.5, 0, 7); g.strokeStyle = q.missing.includes(id) ? WARN : TEAL; g.stroke(); } if (EXTRA.includes(id)) text(g, id, x0 + (id === 'M3' ? 20 : -20), y0, MUTED, id === 'M3' ? 'left' : 'right', 17, 600); }
  text(g, t('dg_rear'), 10, h / 2, MUTED, 'left', 20);
}
export function drawRoom(g, w, h, s, t) {
  clear(g, w, h); const p = s.part, q = margin(p, s.size), x0 = 24, L = w - 48, k = L / (PARTS[p].limit * 1.12), over = q.status === 'over', yb = 150; text(g, t('part_n_' + p), x0, 34, INK, 'left', 22, 600);
  g.fillStyle = '#eef1f2'; g.fillRect(x0, yb - 44, q.limit_mm * k, 88); g.fillStyle = over ? WARN : TEAL; g.fillRect(x0, yb - 26, q.size_mm * k, 52); g.strokeStyle = INK; g.lineWidth = 3; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(x0 + q.limit_mm * k, yb - 62); g.lineTo(x0 + q.limit_mm * k, yb + 62); g.stroke(); g.setLineDash([]);
  text(g, `${q.size_mm}`, x0 + 12, yb, '#ffffff', 'left', 22, 600); text(g, `${t('dg_limit')} ${q.limit_mm}`, x0 + q.limit_mm * k - 8, yb - 60, INK, 'right', 18, 600); text(g, over ? `${t('dg_over')} ${-q.margin_mm} ${t('mm_u')}` : `${t('dg_left')} ${q.margin_mm} ${t('mm_u')}`, x0, 238, over ? WARN : TEAL, 'left', 24, 600); text(g, t('dg_only'), x0, 284, MUTED, 'left', 20);
}
export function drawPlugs(g, w, h, s, t) {
  clear(g, w, h); const kinds = ['pwm', 'argb', 'rgb12'], W = w / 3; kinds.forEach((k, i) => { const cx = W * i + W / 2, on = s.port === k, y0 = 128, c = k === 'rgb12' ? WARN : TEAL; if (on) { g.fillStyle = '#f3f5f6'; g.beginPath(); g.roundRect(W * i + 6, 14, W - 12, h - 28, 9); g.fill(); g.strokeStyle = c; g.lineWidth = 2.5; g.stroke(); }
    g.fillStyle = k === 'rgb12' ? '#ffffff' : '#2b3135'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.roundRect(cx - 62, y0 - 28, 124, 56, 5); g.fill(); g.stroke(); if (k === 'pwm') { g.fillRect(cx - 48, y0 - 40, 12, 12); g.fillRect(cx + 4, y0 - 40, 12, 12); }
    for (let n = 0; n < 4; n++) { const x = cx - 42 + n * 28; if (k === 'argb' && n === 2) { g.strokeStyle = '#8b979c'; g.setLineDash([4, 4]); g.strokeRect(x - 7, y0 - 7, 14, 14); g.setLineDash([]); continue; } g.fillStyle = k === 'rgb12' ? '#c9d0d3' : '#0c0f10'; g.fillRect(x - 7, y0 - 7, 14, 14); g.strokeStyle = '#8b979c'; g.strokeRect(x - 7, y0 - 7, 14, 14); }
    text(g, t('dp_' + k), cx, 206, INK, 'center', 20, 600); text(g, t('dp_' + k + '_v'), cx, 236, c, 'center', 18, 600); text(g, t('dp_' + k + '_w'), cx, 268, MUTED, 'center', 18); });
}
export function drawStack(g, w, h, s, t) {
  clear(g, w, h); const k = 3.4, x0 = 26, x1 = w * .5, y0 = 46, r360 = s.layout === 'r360', q = stack(r360 ? s.rad : 0), lim = y0 + ROOF.max_stack * k; g.fillStyle = INK; g.fillRect(x0, y0 - 8, x1 - x0, 8); let y = y0;
  if (r360) { g.fillStyle = '#7f8a90'; g.fillRect(x0 + 10, y, x1 - x0 - 20, s.rad * k); text(g, `${t('dg_rad')} ${s.rad}`, (x0 + x1) / 2, y + s.rad * k / 2, '#ffffff', 'center', 18, 600); y += s.rad * k; } g.fillStyle = '#2b3135'; g.fillRect(x0 + 10, y, x1 - x0 - 20, ROOF.fan_t * k); text(g, `${t('dg_fan')} ${ROOF.fan_t}`, (x0 + x1) / 2, y + ROOF.fan_t * k / 2, '#ffffff', 'center', 18, 600); y += ROOF.fan_t * k;
  const over = q.status === 'over'; g.strokeStyle = over ? WARN : TEAL; g.lineWidth = 3; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(x0, lim); g.lineTo(x1 + 24, lim); g.stroke(); g.setLineDash([]); const X = x1 + 34; text(g, `${t('dg_limit')} ${ROOF.max_stack}`, X, lim, INK, 'left', 18, 600); text(g, r360 ? `${s.rad} + ${ROOF.fan_t} = ${q.total_mm}` : `${ROOF.fan_t}`, X, 76, over ? WARN : TEAL, 'left', 26, 600); text(g, over ? `${t('dg_over')} ${-q.margin_mm}` : `${t('dg_left')} ${q.margin_mm}`, X, 110, over ? WARN : TEAL, 'left', 18);
  const bad = r360 && s.ram >= ROOF.ram_below; g.fillStyle = bad ? WARN : '#2f6a58'; g.fillRect(x0 + 40, h - 36 - s.ram * 1.1, 26, s.ram * 1.1); text(g, `${t('ram_l')} ${s.ram}`, x0 + 78, h - 56, bad ? WARN : INK, 'left', 18, 600); text(g, t('dg_ram'), X, h - 56, MUTED, 'left', 18);
}

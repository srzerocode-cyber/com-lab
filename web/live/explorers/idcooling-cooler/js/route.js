// Fan leads and splitter leads: smooth paths with a kept length. Shared by the layout script, Blender (through metadata) and the viewer.
// Units mm, cooler frame: X across the fan face, Y intended airflow, Z away from the CPU.
export const LEAD = { length: 200, wire_r: .62, pitch: 1.34, wires: 4, samples: 72 };
export const SPLIT = { trunk: 74, wire_r: .62, pitch: 1.34, wires: 4, samples: 40 };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return a.map(v => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const V = { add, sub, dot, len, nrm, crs };
function curve(C, n) {                       // centripetal Catmull-Rom, then even spacing
  const D = [], m = 14; const T = [0]; for (let i = 1; i < C.length; i++) T.push(T[i - 1] + Math.sqrt(Math.max(1e-6, len(sub(C[i], C[i - 1])))));
  const e0 = add(C[0], sub(C[1], C[0]), -1), e1 = add(C.at(-1), sub(C.at(-1), C.at(-2)), 1), Q = [e0, ...C, e1], U = [-T[1], ...T, 2 * T.at(-1) - T.at(-2)];
  for (let i = 1; i < Q.length - 2; i++) for (let k = 0; k < m; k++) { const t = U[i] + (U[i + 1] - U[i]) * k / m, L = (a, b, ta, tb) => a.map((v, j) => v + (b[j] - v) * (t - ta) / (tb - ta)); const A1 = L(Q[i - 1], Q[i], U[i - 1], U[i]), A2 = L(Q[i], Q[i + 1], U[i], U[i + 1]), A3 = L(Q[i + 1], Q[i + 2], U[i + 1], U[i + 2]); D.push(L(L(A1, A2, U[i - 1], U[i + 1]), L(A2, A3, U[i], U[i + 2]), U[i], U[i + 1])); }
  D.push(C.at(-1)); const S = [0]; for (let i = 1; i < D.length; i++) S.push(S[i - 1] + len(sub(D[i], D[i - 1]))); const L = S.at(-1), P = []; let j = 0;
  for (let i = 0; i <= n; i++) { const s = L * i / n; while (j < S.length - 2 && S[j + 1] < s) j++; const f = (s - S[j]) / Math.max(1e-9, S[j + 1] - S[j]); P.push(D[j].map((v, k) => v + (D[j + 1][k] - v) * Math.min(1, f))); }
  return { P, L };
}
/** a, da: start and its direction; b, db: end and the direction of travel there; way: points in between with a slack direction {p, s}; side: ribbon width direction at the start */
export function route({ a, da, b, db, way, L, side, sideEnd, n = LEAD.samples, stiff = 9 }) {
  const at = k => curve([a, add(a, da, stiff), ...way.map(w => add(w.p, w.s, k)), add(b, db, -stiff), b], n);
  let lo = 0, hi = 1; const l0 = at(0).L; let best = at(0);
  if (L && l0 < L) { while (at(hi).L < L && hi < 400) hi *= 1.6; for (let i = 0; i < 34; i++) { const m = (lo + hi) / 2; best = at(m); if (best.L < L) lo = m; else hi = m; } }
  const P = best.P, T = P.map((p, i) => nrm(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])));
  const W = []; let w = nrm(sub(side, T[0].map(v => v * dot(side, T[0])))); for (let i = 0; i <= n; i++) { w = nrm(sub(w, T[i].map(v => v * dot(w, T[i])))); W.push(w); }
  if (sideEnd) { const t = T[n], c = nrm(sub(sideEnd, t.map(v => v * dot(sideEnd, t)))), q = crs(t, W[n]); let ang = Math.atan2(dot(c, q), dot(c, W[n])); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI; for (let i = 0; i <= n; i++) { const f = i / n, g = ang * f * f * (3 - 2 * f), y = crs(T[i], W[i]); W[i] = nrm(add(W[i].map(v => v * Math.cos(g)), y, Math.sin(g))); } }
  return { P, T, W, N: P.map((_, i) => crs(T[i], W[i])), length: best.L, miss: L ? best.L - L : 0 };
}
// ---- places --------------------------------------------------------------------------------------------------------------
export const PLACE = { towerY: 5, fanZ: 90, fanY: { in: -31.5, out: 41.5 }, exitX: 8, header: [66.83, -38.94, -9.6], sys: [-50.63, 68.34, -9.6], outlet: { in: [58.5, -2, 2.2], out: [70.5, -2, 2.2] } };
/** where the lead leaves the frame: lower edge, on the strut side. flip = frame turned half a turn about Z */
export function exitOf(which, flip = false, shift = 0) { const s = flip ? -1 : 1; return { a: [PLACE.exitX * s, PLACE.fanY[which] + s * 10.4 + shift, 30.2], da: [0, 0, -1], side: [s, 0, 0] }; }
/** pose: free (beside the cooler), parked (held clear of the board), installed = splitter, cpu_fan1, sys_fan1. d: how far the plug still is from its seat */
export function lead(which, pose, { flip = false, d = 0 } = {}) {
  const e = exitOf(which, flip), sg = which === 'in' ? -1 : 1, y0 = PLACE.fanY[which], low = which === 'out' && flip ? 4 : 9, past = which === 'out' && flip ? [{ p: [-6, 43, 25], s: [0, 0, 0] }] : [];   // a turned exhaust fan has its lead above the bridge screw: pass it first
  if (pose === 'free') { const b = [58, y0 + sg * 46, 2.6]; return route({ ...e, b, db: [1, 0, 0], sideEnd: [0, 1, 0], L: LEAD.length, stiff: 5, way: [{ p: [flip ? 0 : 11, y0 + sg * 15, 17], s: [0, 0, 0] }, { p: [12, y0 + sg * 21, 4], s: [-.45, sg * .4, 0] }, { p: [4, y0 + sg * 40, 1.0], s: [-1, sg * .55, 0] }, { p: [28, y0 + sg * 50, 1.0], s: [-.1, sg * .9, 0] }] }); }
  if (pose === 'parked') return route({ ...e, stiff: low, b: [112, y0 - 2, 52], db: [0, 0, 1], sideEnd: [0, 1, 0], L: LEAD.length, way: [...past, { p: [40, y0 + sg * 3, 26.5], s: [0, sg * .1, 0] }, { p: [78, y0, 26], s: [0, 0, 0] }, { p: [102, y0 + 2, 22], s: [.7, .1, -.6] }, { p: [116, y0 + 2, 34], s: [1, .1, -.1] }] });
  if (pose === 'cpu_fan1') { const h = PLACE.header; return route({ ...e, stiff: low, b: [h[0], h[1], h[2] + 20.5 + d], db: [0, 0, -1], sideEnd: [0, 1, 0], L: LEAD.length, way: which === 'in' ? [{ p: [30, y0 + 2, 24.5], s: [0, .3, 0] }, { p: [60, y0 + 14, 26], s: [.1, .8, .1] }, { p: [88, h[1] + 24, 34 + d * .4], s: [1, .7, .5] }, { p: [84, h[1] + 5, 44 + d * .8], s: [.7, -.1, .8] }] : [...past, { p: [44, 44, 22], s: [.1, .5, 0] }, { p: [70, 14, 24 + d * .5], s: [1, .3, .6] }] }); }
  if (pose === 'sys_fan1') { const h = PLACE.sys; return route({ ...e, b: [h[0], h[1], h[2] + 20.5 + d], db: [0, 0, -1], sideEnd: [1, 0, 0], L: LEAD.length, way: which === 'out' ? [{ p: [-14, 60, 24], s: [0, .8, .1] }, { p: [-46, 72, 34 + d * .7], s: [-.5, 1, .8] }] : [{ p: [-40, -30, 25], s: [-.2, -.3, 0] }, { p: [-68, 14, 24], s: [-1, 0, .1] }, { p: [-68, 56, 26 + d * .7], s: [-.6, .3, .3] }] }); }
  const o = PLACE.outlet[which], b = [o[0], o[1] + 27 + d, o[2]];
  const way = which === 'in' ? [{ p: [40, -34, 23], s: [.1, -.2, 0] }, { p: [80, -8, 26], s: [.8, -.3, .2] }, { p: [76, 34, 18], s: [.8, .8, .2] }] : [...past, { p: [34, 47, 19], s: [.1, .45, 0] }, { p: [64, 44, 12], s: [.45, 1, .1] }];
  return route({ ...e, b, db: [0, -1, 0], sideEnd: [1, 0, 0], stiff: low, L: LEAD.length, way });
}
/** splitter: plug on the header, two sockets beside it */
export function splitter(which) { const h = PLACE.header, o = PLACE.outlet[which], a = [h[0], h[1], h[2] + 20.5]; return route({ a, da: [0, 0, 1], b: [o[0], o[1], o[2]], db: [0, 1, 0], side: [0, 1, 0], sideEnd: [1, 0, 0], L: SPLIT.trunk, n: SPLIT.samples, stiff: 7, way: [{ p: [(h[0] + o[0]) / 2, -24, 17], s: [which === 'in' ? .5 : 1.2, 0, 1] }] }); }
export const plugAt = r => ({ p: r.P.at(-1), y: r.T.at(-1), x: r.W.at(-1), z: r.N.at(-1) });

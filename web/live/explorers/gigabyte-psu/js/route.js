// Cable paths with their published length. Pure code: the layout script, Blender (through metadata/cable_routes.json) and the page all use it.
// Frame: PSU reference pose in mm, +X across the rear, +Y into the case, +Z towards the fan. A path starts at the exit face, y = 140.
// Lengths, plug order and plug spacing are published. The way a lead lies, and which lead sits where in the stack, is our own drawing.
export const EXIT = { x: 60.5, y: 140, stub: 14 };
export const PITCH = { wide: 1.9, storage: 2.4 }, WIRE_R = .93;
export const HARNESS = {
  h01: { len: 600, wires: 24, rows: 2, pitch: 1.9, z: 9, plugs: [{ id: 'atx_main', s: 600, type: 'atx' }], col: 46, fan: 78 },
  h02: { len: 650, wires: 8, rows: 1, pitch: 1.9, z: 3, plugs: [{ id: 'eps_01', s: 650, type: 'eps' }], col: 6, fan: 22, tail: { id: 'h02b', len: 120, plugs: [{ id: 'eps_02', s: 120, type: 'eps' }] } },
  h03: { len: 600, wires: 8, rows: 1, pitch: 1.9, z: -1, plugs: [{ id: 'pcie_01', s: 600, type: 'pcie' }], col: -16, fan: -18 },
  h04: { len: 600, wires: 8, rows: 1, pitch: 1.9, z: -5, plugs: [{ id: 'pcie_02', s: 600, type: 'pcie' }], col: -38, fan: -58 },
  h05: { len: 860, wires: 5, rows: 1, pitch: 2.4, z: -9, plugs: [{ id: 'sata_01', s: 500, type: 'sata' }, { id: 'sata_02', s: 620, type: 'sata' }, { id: 'sata_03', s: 740, type: 'sata' }, { id: 'peripheral_01', s: 860, type: 'per' }], col: -62, fan: -100 },
  h06: { len: 860, wires: 5, rows: 1, pitch: 2.4, z: -13, plugs: [{ id: 'sata_04', s: 500, type: 'sata' }, { id: 'sata_05', s: 620, type: 'sata' }, { id: 'peripheral_02', s: 740, type: 'per' }, { id: 'peripheral_03', s: 860, type: 'per' }], col: -88, fan: -142 },
};
export const FLOOR = -43;
/** Offset of the two halves of a split CPU plug when only one half goes on a 4-pin header. */
export const EPS_SPLIT = [4.2, 14.8];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(...a), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** Installed pose: the supply is turned half a turn about Y so that its fan faces the vent in the floor. The turn is its own inverse. */
export const flip = p => [-p[0], p[1], -p[2]];
// centripetal Catmull-Rom through points; every point carries a width direction
function curve(C, sub_ = 14) {
  const P = [], W = [], n = C.length, g = i => i < 0 ? add(C[0].p, sub(C[1].p, C[0].p), -1) : i >= n ? add(C[n - 1].p, sub(C[n - 2].p, C[n - 1].p), -1) : C[i].p;
  for (let i = 0; i < n - 1; i++) { const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2), d = (a, b) => Math.max(1e-3, Math.sqrt(len(sub(a, b)))), t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < sub_; k++) { const u = k / sub_, t = t1 + (t2 - t1) * u, L = (a, b, ta, tb) => a.map((v, j) => v * (tb - t) / (tb - ta) + b[j] * (t - ta) / (tb - ta)), a1 = L(p0, p1, 0, t1), a2 = L(p1, p2, t1, t2), a3 = L(p2, p3, t2, t3), b1 = L(a1, a2, 0, t2), b2 = L(a2, a3, t1, t3); P.push(L(b1, b2, t1, t2)); W.push(mix(C[i].w, C[i + 1].w, u * u * (3 - 2 * u))); } }
  P.push(C[n - 1].p); W.push(C[n - 1].w); return { P, W };
}
const total = P => { let s = 0; for (let i = 1; i < P.length; i++) s += len(sub(P[i], P[i - 1])); return s; };
/** ctrl(k) gives the control points for a slack value k. k is searched until the arc has the published length. */
export function solve(ctrl, want, lo, hi) {
  const f = k => total(curve(ctrl(k)).P) - want; let a = lo, b = hi, fa = f(a), fb = f(b); if (fa * fb > 0) return { k: Math.abs(fa) < Math.abs(fb) ? a : b, miss: Math.min(Math.abs(fa), Math.abs(fb)), short: fa > 0 };
  for (let i = 0; i < 34; i++) { const m = (a + b) / 2, q = f(m); if (q * fa > 0) { a = m; fa = q; } else b = m; } return { k: (a + b) / 2, miss: 0 };
}
/** Equal steps along the arc: position, tangent, width and normal at each station. */
export function stations(C, n, tail = 0) {
  const { P, W } = curve(C), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1]))); const L = S.at(-1), out = { P: [], T: [], W: [], N: [], length: L }; let j = 1;
  for (let i = 0; i <= n; i++) { const s = L * i / n; while (j < S.length - 1 && S[j] < s) j++; const u = (s - S[j - 1]) / (S[j] - S[j - 1] || 1); out.P.push(mix(P[j - 1], P[j], u)); out.W.push(mix(W[j - 1], W[j], u)); }
  const m = out.P; m.forEach((p, i) => { const t = unit(sub(m[Math.min(n, i + 1)], m[Math.max(0, i - 1)])); let w = out.W[i]; w = unit(add(w, t, -dot(w, t))); out.T.push(t); out.W[i] = w; out.N.push(cross(w, t)); }); return out;
}
const X = [1, 0, 0], Y = [0, 1, 0], c = (p, w = X) => ({ p, w });
const lead = (h, x, y1, zf) => [c([EXIT.x, EXIT.y, h.z]), c([EXIT.x, EXIT.y + 18, h.z]), c([EXIT.x + (x - EXIT.x) * .3, EXIT.y + 40, h.z + (zf - h.z) * .35]), c([EXIT.x + (x - EXIT.x) * .82, EXIT.y + 78, zf + 5]), c([x, y1, zf])];
const SW = { atx: 9, eps: 8, pcie: 8 };
/** Folded in front of the supply, as when it has just been unpacked. */
function folded(id) {
  const h = HARNESS[id], x = h.col, r = 11, zf = FLOOR + (h.rows > 1 ? 4.6 : 4), y0 = 245, storage = h.plugs.length > 1;
  const fold = k => [...lead(h, x, y0, zf), c([x, y0 + k, zf]), c([x, y0 + k + r, zf + r]), c([x, y0 + k, zf + 2 * r]), c([x, y0 + 12, zf + 2 * r]), c([x, y0 + 12 - r, zf + 3 * r]), c([x, y0 + 12, zf + 4 * r])];
  if (!storage) return k => [...fold(k), c([x, y0 + k * .75, zf + 4 * r]), c([x, y0 + k + 34, zf + 2.2 * r]), c([x, y0 + k + 62, FLOOR + SW[h.plugs[0].type]]), c([x, y0 + k + 78, FLOOR + SW[h.plugs[0].type]])];
  return k => chain([...fold(k), c([x, y0 + k * .7, zf + 4 * r])], x, y0 + k + 46);
}
const HANG = 17.5;   // height of the lead above the face of a plug that hangs from it
/** Four plugs along the lead: each stands on its face, the lead arches between them. */
function chain(start, x, y1) { const z = FLOOR + HANG, st = 50, up = 41, f = [c([x, y1 - 11, z + 7]), c([x, y1, z]), c([x, y1 + 8, z + 4])]; return [...start, ...f.slice(0, 2), ...arch(x, y1, y1 + st, z, up), c([x, y1 + st, z]), ...arch(x, y1 + st, y1 + 2 * st, z, up), c([x, y1 + 2 * st, z]), ...arch(x, y1 + 2 * st, y1 + 3 * st - 10, z, up + 2), c([x, y1 + 3 * st - 4, FLOOR + 12]), c([x, y1 + 3 * st + 14, FLOOR + 6])]; }
const arch = (x, a, b, z, up) => [c([x, a + (b - a) * .2, z + up * .62]), c([x, (a + b) / 2, z + up]), c([x, a + (b - a) * .8, z + up * .62])];
/** Opened out into six separate paths, still held at the exit. */
function fanned(id) {
  const h = HARNESS[id], x = h.fan, zf = FLOOR + 4, storage = h.plugs.length > 1, s = [c([EXIT.x, EXIT.y, h.z]), c([EXIT.x, EXIT.y + 20, h.z]), c([EXIT.x + (x - EXIT.x) * .45, EXIT.y + 62, h.z + 4])];
  if (storage) return k => chain([...s, c([x, EXIT.y + 120, h.z + k * .7]), c([x, EXIT.y + 155, h.z + k]), c([x, EXIT.y + 190, h.z + k * .6])], x, EXIT.y + 235);
  return k => [...s, c([x, EXIT.y + 115, h.z + k * .6]), c([x, EXIT.y + 150, h.z + k]), c([x, EXIT.y + 185, h.z + k * .55]), c([x, EXIT.y + 220, zf]), c([x, EXIT.y + 252, zf + k * .5]), c([x, EXIT.y + 280, zf + k * .8]), c([x, EXIT.y + 308, zf + k * .45]), c([x, EXIT.y + 336, FLOOR + SW[h.plugs[0].type]]), c([x, EXIT.y + 354, FLOOR + SW[h.plugs[0].type]])];
}
// ---- fitted in the example case. Points are written in case coordinates (+Z up, fan down) and turned into the supply's frame ----
/** Example case, own drawing. Tray behind the board, floor, shroud, openings and the places the plugs go to. `back` is where the wires enter the plug. */
export const CASE = {
  tray_x: -88, board_x: -80, board: { y: 6, z: 72 }, floor_z: -46, shroud_z: 60, depth: 410, top_z: 345, side_x: 122, behind_x: -112,
  grommets: { atx: { y: [220, 246], z: [172, 232] }, cpu: { y: [30, 78], z: [313, 329] }, gpu: { y: [220, 246], z: [88, 150] } }, cut: { y: [150, 398], z: [-42, 50] },
  drive: { at: [20, 330, -18] }, card: { slot_z: 125.61, y: [0, 192], x: [-71, 40], power_y: 170 },
  targets: {
    atx_pwr1: { back: [-53.2, 197.16, 199.17], m: [-1, 0, 0], w: [0, 0, 1], takes: 'atx' }, cpu_pwr1: { back: [-53.2, 53.89, 295.49], m: [-1, 0, 0], w: Y, takes: 'eps' },
    gpu_8pin: { back: [63, 170, 125.6], m: [-1, 0, 0], w: Y, takes: 'pcie' }, drive_power: { back: [-68.6, 357.3, -14.4], m: [1, 0, 0], w: Y, takes: 'sata' },
  },
};
const BX = -101;
function start(h) { const z = -h.z; return [[[-EXIT.x, EXIT.y, z], [-1, 0, 0]], [[-EXIT.x - 1, EXIT.y + 16, z], [-1, 0, 0]]]; }
const turn = L => L.map(([p, w]) => c(flip(p), flip(w)));
/** Where each lead goes in the example case. `d` pulls the plug back from its seat along the plug direction. */
function fitted(id, target, d = 0) {
  const h = HARNESS[id], t = CASE.targets[target], s = start(h), U = [0, -1, 0], e = Math.min(1, d / 20); const b = t && add(t.back, t.m, -d), tail = t && [[add(b, t.m, -26), t.w], [add(b, t.m, -9), t.w], [b, t.w]];
  if (target === 'atx_pwr1') return k => turn([...s, [[-78, 186, -h.z + 4], [-.7, -.7, 0]], [[BX, 214 + k, 4], U], [[BX, 226 + k, 40], U], [[BX, 226 + k * .5, 110], U], [[BX, 231, 176], [0, -.9, .4]], [[-92, 233, 197], [0, -.7, .7]], [[-74, 233, 199.17], [0, -.3, .95]], [add([0, 0, 0], [Math.min(-22, b[0] + 27), 222, 199.17]), t.w], ...tail]);
  if (target === 'cpu_pwr1') return k => turn([...s, [[-78, 186, -h.z + 4], [-.7, -.7, 0]], [[BX, 205 + k, 6], U], [[BX, 200 + k, 60], U], [[BX, 130 + k * .3, 170], U], [[BX, 62, 262], U], [[BX, 54, 306], [0, -1, 0]], [[-86, 53.9, 321], U], [[-60, 53.9, 322], U], [[b[0] + 34, 53.9, 309], U], ...tail.map(([p, w]) => [p, [-w[0], -w[1], -w[2]]]).slice(1)]);
  if (target === 'gpu_8pin') return k => turn([...s, [[-78, 186, -h.z + 4], [-.7, -.7, 0]], [[BX, 210 + k, 2], U], [[BX, 222 + k, 46], U], [[BX, 232, 96], [0, -.9, 0]], [[-86, 234, 119], U], [[-55, 236, 125.6], U], [[10, 238, 125.6], [.5, -.86, 0]], [[b[0] + 24, 216, 125.6], [.98, -.2, 0]], [[b[0] + 36, 186, 125.6], [.6, .8, 0]], [[b[0] + 24, 172, 125.6], t.w], ...tail.slice(1)].map(([p, w], i, A) => i >= A.length - 4 ? [p, [-w[0], -w[1], -w[2]]] : [p, w]));
  // storage lead with its first plug on the drive; the rest is parked behind the tray
  if (target === 'drive_power') return (k, q = 0) => turn([...s, [[-76, 184, -h.z + 2], [-.8, .6, 0]], [[-97, 226, 6], [-.3, .95, 0]], [[-107, 268, 24], Y], [[-108, 300, 70 + k * .6], Y], [[-108, 316, 100 + k], Y], [[-108, 336, 108 + k], Y], [[-107, 352, 92 + k * .9], Y], [[-98, 357, 52], Y], [[b[0] - 7, 357.3, 18], Y], [b, Y], [[b[0] - 3, 357, -29], Y], [[b[0] - 14 + 26 * e, 355, -39], Y], [[-92 + 14 * e, 352, -24], Y], [[-93 + 6 * e, 350, 20], Y], [[-93, 350, 120], Y], [[-93, 350, 220], Y], [[-93, 350, 262 + q], Y]]);
  return k => turn(park(id, s, k));
}
/** Leads that are not needed: folded in front of the supply under the shroud, or tied behind the tray. */
function park(id, s, k) {
  if (id === 'h06') return [...s, [[-76, 180, 8], [-.8, .6, 0]], [[-90, 230, -8], [0, 1, 0]], [[-93, 330, 4], Y], [[-93, 378, 40 + k * .4], Y], [[-93, 372, 66 + k], Y], [[-93, 352, 72 + k], Y], [[-93, 334, 50 + k * .5], Y], [[-93, 326, 22], Y], [[-93, 309, 6], Y], [[-93, 294, 26], Y], [[-93, 292, 90], Y], [[-93, 292, 160], Y], [[-93, 292, 260], Y], [[-93, 292, 318], Y]];
  const x = { h01: 80, h02: 53, h03: 29 }[id] ?? 4, z0 = -39, r = 6, y0 = 166, y1 = 166 + k, w = [-1, 0, 0], L = [...s, [[-34, 158, z0 + 16], w], [[x - 20, 163, z0 + 3], w], [[x, y0 + 6, z0], w]]; let z = z0;
  for (let i = 0; i < 3; i++) L.push([[x, y1, z], w], [[x, y1 + r, z + r], w], [[x, y1, z + 2 * r], w], [[x, y0 + 8, z + 2 * r], w], [[x, y0 + 8 - r, z + 3 * r], w], [[x, y0 + 8, z + 4 * r], w]), z += 4 * r;
  L.push([[x, y1 - 22, z], w], [[x, y1 - 4, z], w]); return L;
}
/** First plug exactly on its place: the way to it has its own published length, and so has the rest of the lead. */
function twoPart(f, at, cut, want) {
  const upto = C => total(curve(C).P.slice(0, 14 * at + 1)), find = (g, w, a, b) => { for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (g(m) < w) a = m; else b = m; } return (a + b) / 2; }; let k = 0, q = 0;
  for (let i = 0; i < 4; i++) { k = find(v => upto(f(v, q)), cut, -60, 260); q = find(v => total(curve(f(k, v)).P), want, -140, 80); } return { k, q };
}
const RANGE = { product: [20, 260], fan: [5, 420] };
export const DEFAULT_TARGET = { h01: 'atx_pwr1', h02: 'cpu_pwr1', h03: 'gpu_8pin', h04: null, h05: 'drive_power', h06: null };
/** One lead in one pose. Returns stations plus the arc length and the part of the length that did not fit, if any. */
export function route(id, pose, { target = DEFAULT_TARGET[id], d = 0, step = 6 } = {}) {
  if (pose === 'installed' && target === 'drive_power' && HARNESS[id].plugs.length > 1) { const h = HARNESS[id], f = fitted(id, target, d), { k, q } = twoPart(f, 11, h.plugs[0].s, h.len), st = stations(f(k, q), Math.round(h.len / step)); st.k = k; st.miss = +(st.length - h.len).toFixed(3); return st; }
  const h = HARNESS[id], f = pose === 'product' ? folded(id) : pose === 'fan' ? fanned(id) : fitted(id, target, d), want = h.len, r = solve(f, want, ...(RANGE[pose] ?? (id === 'h04' || id === 'h03' && !target || id === 'h01' && !target || id === 'h02' && !target ? [20, 110] : [-60, 260]))), C = f(r.k), st = stations(C, Math.round(want / step)); st.k = r.k; st.miss = +(st.length - want).toFixed(3); return st;
}
/** The short second section of the CPU lead: it leaves the back of the first plug and turns round. */
export function tailRoute(first, pose, { step = 5, d = 0, target = 'cpu_pwr1' } = {}) {
  const n = first.P.length - 1, b = first.P[n], t = first.T[n], w = first.W[n], N = first.N[n], at = (a, u, q = 0) => add(add(add(b, t, a), N, u), w, q); let f;
  if (pose === 'installed' && !target) { const W = first.W[n], [x, y, z] = flip(b), p = (a, u) => c(flip([x, a, u]), W); f = k => [p(y, z), p(y - 10, z + 1), p(y - 24, z + 10), p(y - 44, z + 15), p(y - 70, z + 15), p(y - 80 - k, z + 15), p(y - 92 - k, z + 15)]; const r = solve(f, 120, -30, 60), st = stations(f(r.k), Math.round(120 / step)); st.miss = +(st.length - 120).toFixed(3); return st; }
  if (pose === 'installed' && target === 'cpu_pwr1') { const W = first.W[n]; f = k => [c(b, W), c(at(-10, 2), W), c(at(-24, 12), W), c(flip([-40 + d * .8, 66, 324 + k * .2]), W), c(flip([-52 + d * .6, 96 + k * .5, 329 + k * .1]), W), c(flip([-58 + d * .5, 120 + k, 328]), W), c(flip([-62 + d * .5, 138 + k, 326]), W)]; const r = solve(f, 120, -60, 60), st = stations(f(r.k), Math.round(120 / step)); st.miss = +(st.length - 120).toFixed(3); return st; }
  f = k => [c(b, w), c(at(-8, 2), w), c(at(-20 - k * .3, 13), w), c(at(-14, 27 + k * .3), w), c(at(14, 30 + k * .3), w), c(at(36, 14), w), c(at(48, 0), w), c(at(60, 0), w)]; const r = solve(f, 120, -20, 120), st = stations(f(r.k), Math.round(120 / step)); st.miss = +(st.length - 120).toFixed(3); return st;
}
/** Blend of two poses of the same lead, station by station. The ends of the blend keep the published length; the way between is only a movement. */
export function blend(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b; const P = a.P.map((p, i) => mix(p, b.P[i], t)), n = P.length - 1, o = { P, T: [], W: [], N: [] };
  P.forEach((p, i) => { const q = unit(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])); let w = mix(a.W[i], b.W[i], t); w = add(w, q, -dot(w, q)); if (len(w) < .05) w = add(a.N[i], q, -dot(a.N[i], q)); w = unit(w); o.T.push(q); o.W.push(w); o.N.push(cross(w, q)); }); return o;
}
/** Place and axes of a plug on its lead: x = width, y = plugging direction, z = the third axis. */
export function plugPose(st, h, plug) {
  const n = st.P.length - 1, u = plug.s / h.len * n, i = Math.min(n - 1, Math.floor(u)), f = u - i, p = mix(st.P[i], st.P[i + 1], f), k = f > .5 ? i + 1 : i, w = st.W[k];
  if (plug.s >= h.len - .01) return { p, x: w, y: st.T[n], z: st.N[n] }; const m = st.N[k].map(v => -v); return { p, x: w, y: m, z: cross(w, m) };
}
/** Offset of each wire from the middle of the lead at a distance e before a plug at the end. Rows and columns follow the plug. */
export function wireOffset(h, type, i, e, split = 0) {
  const sp = Array.isArray(split) ? split : [0, split], per = h.wires / h.rows, r = Math.floor(i / per), q = i % per, flat = [(q - (per - 1) / 2) * h.pitch, h.rows > 1 ? (r - .5) * 2 : 0]; if (!type || type === 'sata') return flat;
  let cell; if (type === 'atx') cell = [(q - 5.5) * 4.2, (r - .5) * 4.2, q >= 10]; else if (type === 'per') cell = [(Math.min(q, 3) - 1.5) * 5.08, 0, false]; else { const col = q >> 1; cell = [(col - 1.5) * 4.2, (q % 2 - .5) * 4.2, type === 'eps' ? col > 1 : col > 2]; }
  const g = (v => v * v * (3 - 2 * v))(Math.max(0, Math.min(1, 1 - (e - 3) / 30))), s = (v => v * v * (3 - 2 * v))(Math.max(0, Math.min(1, 1 - (e - 3) / 52))); return [flat[0] + (cell[0] - flat[0]) * g + (cell[2] ? sp[1] : sp[0]) * s, flat[1] + (cell[1] - flat[1]) * g];
}

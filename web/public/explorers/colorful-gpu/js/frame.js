// One original triangle taken step by step from its three corners to the monitor. Pure numbers, no DOM, no graphics library.
// It shows the order of the work, not the design of a real graphics chip.
export const STAGES = ['empty', 'commands', 'vertices', 'raster', 'shading', 'store', 'display'], W = 24, H = 15;
export const CORNERS = [{ p: [-1.05, -.72, 0], c: [232, 74, 60] }, { p: [1.05, -.72, 0], c: [38, 166, 118] }, { p: [0, .98, 0], c: [52, 104, 214] }];
/** Which parts of the card a step is about, and which way the example data moves. */
export const FOCUS = { empty: null, commands: 'pcie_edge', vertices: 'gpu_package', raster: 'gpu_package', shading: 'gpu_package', store: 'gddr7_group', display: 'dp_1' }, FLOW = { commands: 'commands', vertices: 'read', shading: 'read', store: 'store', display: 'scan' };
/** Corner positions in picture cells after turning the camera by `yaw` degrees. */
export function project(yaw = 0) { const a = yaw * Math.PI / 180, D = 3.6; return CORNERS.map(({ p: [x, y, z] }) => { const u = x * Math.cos(a) + z * Math.sin(a), d = D - (-x * Math.sin(a) + z * Math.cos(a)), k = 3.05 / d; return { x: W / 2 + u * k * H * .52, y: H / 2 - y * k * H * .52, w: 1 / d }; }); }
const edge = (a, b, x, y) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
/** Cells whose centre lies inside the triangle, with weights corrected for perspective. */
export function raster(yaw = 0) {
  const [a, b, c] = project(yaw), A = edge(a, b, c.x, c.y), out = []; if (Math.abs(A) < 1e-6) return out;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i + .5, y = j + .5, w = [edge(b, c, x, y) / A, edge(c, a, x, y) / A, edge(a, b, x, y) / A]; if (w.some(v => v < 0)) continue; const q = [w[0] * a.w, w[1] * b.w, w[2] * c.w], s = q[0] + q[1] + q[2]; out.push({ i, j, w: q.map(v => v / s) }); }
  return out;
}
/** Colour of one cell: the corner colours mixed, darkened by a simple stripe picture read from memory. */
export function shade(cell, texture = true) { const v = cell.w[2], band = texture && Math.floor(v * 7) % 2 ? .78 : 1; return [0, 1, 2].map(k => Math.round(CORNERS.reduce((s, q, n) => s + q.c[k] * cell.w[n], 0) * band)); }
export class Frame {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { stage: 0, yaw: 0, wire: false }); }
  get name() { return STAGES[this.stage]; }
  step(d = 1) { const n = this.stage + d; if (n < 0 || n >= STAGES.length) return false; this.stage = n; return true; }
}

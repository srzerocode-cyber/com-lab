// Text labels beside the model with a thin leader line. Plain DOM text, so Thai shaping and zoom stay sharp.
import * as THREE from 'three';
const NS = 'http://www.w3.org/2000/svg';
export class LabelLayer {
  constructor(host) { this.host = host; this.svg = document.createElementNS(NS, 'svg'); host.append(this.svg); this.items = []; }
  /** items: [{ id, text, at() -> Vector3[] (left and right end points) }] */
  set(items) { for (const i of this.items) { i.el.remove(); i.line.remove(); } this.items = items.map(it => { const el = document.createElement('span'), line = document.createElementNS(NS, 'path'); el.textContent = it.text; this.host.append(el); this.svg.append(line); return { ...it, el, line }; }); this.host.hidden = !items.length; for (const i of this.items) { i.w = i.el.offsetWidth; i.h = i.el.offsetHeight; } }
  update(camera, w, h) {
    if (!this.items.length) return; const sides = { l: [], r: [] }, gap = Math.max(14, w * .035);
    for (const i of this.items) { const pts = i.at(), off = !pts.every(p => Number.isFinite(p.x + p.y + p.z)); i.el.style.visibility = i.line.style.visibility = off ? 'hidden' : ''; if (off) continue; const [a, b] = pts.map(p => { p.project(camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; }); const right = i.side ? i.side === 'r' : (a[0] + b[0]) / 2 > w / 2, p = right ? (a[0] > b[0] ? a : b) : (a[0] > b[0] ? b : a); i.p = p; i.right = right; i.y = p[1]; if (i.under) continue; sides[right ? 'r' : 'l'].push(i); }
    // names under a row of small parts: steps down from right to left, so no name covers a part and no line crosses a name
    const U = this.items.filter(i => i.under && i.p && i.el.style.visibility !== 'hidden').sort((a, b) => b.p[0] - a.p[0]); if (U.length) { let y = Math.min(Math.max(...U.map(i => i.p[1])) + 12, h - 6 - U.reduce((t, i) => t + i.h + 5, 0)); for (const i of U) { i.y = y + i.h / 2; y += i.h + 5; const x = Math.min(i.p[0], w - i.w - 6); i.el.style.transform = `translate(${x.toFixed(1)}px,${(i.y - i.h / 2).toFixed(1)}px)`; i.line.setAttribute('d', `M${i.p[0].toFixed(1)} ${i.p[1].toFixed(1)}L${i.p[0].toFixed(1)} ${i.y.toFixed(1)}`); } }
    for (const k of ['l', 'r']) {
      const S = sides[k].sort((a, b) => a.y - b.y); for (let n = 0; n < S.length; n++) S[n].y = Math.max(S[n].y, n ? S[n - 1].y + S[n - 1].h + 5 : S[n].h / 2 + 6); const over = S.length ? S.at(-1).y + S.at(-1).h / 2 + 6 - h : 0; if (over > 0) for (let n = S.length - 1, lim = h - 6; n >= 0; n--) { S[n].y = Math.min(S[n].y, lim - S[n].h / 2); lim = S[n].y - S[n].h / 2 - 5; }
      for (const i of S) { const x = i.right ? Math.min(i.p[0] + gap, w - i.w - 6) : Math.max(i.p[0] - gap - i.w, 6); i.el.style.transform = `translate(${x.toFixed(1)}px,${(i.y - i.h / 2).toFixed(1)}px)`; i.line.setAttribute('d', `M${i.p[0].toFixed(1)} ${i.p[1].toFixed(1)}L${(i.right ? x : x + i.w).toFixed(1)} ${i.y.toFixed(1)}`); }
    }
  }
}
export const ends = (box, front = false) => { const y = (box.min.y + box.max.y) / 2, z = front ? box.max.z : (box.min.z + box.max.z) / 2; return [new THREE.Vector3(box.min.x, y, z), new THREE.Vector3(box.max.x, y, z)]; };

// Dimension lines on the four VESA points. Lives in the display body frame, so it follows tilt.
import * as THREE from 'three';
export class VesaMeasure {
  constructor(frame, layout, unit) {
    this.group = new THREE.Group(); const pts = layout.vesa.centres.map(([x, z]) => [x, z]), y = 61.6, col = 0xc2410c, mat = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }), T = .9;
    const line = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(d[0]) + T, Math.abs(d[1]) + T, T), mat); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -y); this.group.add(m); };
    const [bl, br, tl, tr] = pts; line(bl, br); line(tl, tr); line(bl, tl); line(br, tr); for (const p of pts) { const r = new THREE.Mesh(new THREE.TorusGeometry(6.2, .7, 8, 32), mat); r.position.set(p[0], p[1], -y); this.group.add(r); }
    this.labels = []; for (const [x, z] of [[0, tl[1] + 13], [br[0] + 26, (bl[1] + tl[1]) / 2]]) { const c = Object.assign(document.createElement('canvas'), { width: 320, height: 96 }), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(44, 13.2, 1); s.position.set(x, z, -y); s.userData = { c, t }; this.labels.push(s); this.group.add(s); }
    this.group.traverse(o => { o.renderOrder = 9; }); this.setUnit(unit); this.group.visible = false; frame.add(this.group);
  }
  setUnit(u) { for (const { userData: { c, t } } of this.labels) { const g = c.getContext('2d'); g.clearRect(0, 0, 320, 96); g.fillStyle = '#c2410c'; g.beginPath(); g.roundRect(0, 0, 320, 96, 16); g.fill(); g.fillStyle = '#fff'; g.font = '600 56px Plex, "Leelawadee UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`100 ${u}`, 160, 50); t.needsUpdate = true; } }
}

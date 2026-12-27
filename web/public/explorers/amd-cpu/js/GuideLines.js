// Thin lines from each lifted die to the place it belongs on the substrate.
import * as THREE from 'three';
const DIES = ['ccd_cache', 'ccd_standard', 'iod'];
export class GuideLines {
  constructor(assembly, batches, registry) {
    this.assembly = assembly; this.items = DIES.map(id => { const o = assembly.node(id), b = batches.bounds(r => r.path.includes(id) && !r.path.some(n => n.startsWith('edu_'))), inv = o.matrixWorld.clone().invert(); return { id, o, off: assembly.node(id + '__explode'), rest: assembly.restPosition(id + '__explode').clone(), pts: [[b.min.x, b.max.z], [b.max.x, b.max.z], [b.min.x, b.min.z], [b.max.x, b.min.z]].map(([x, z]) => new THREE.Vector3(x, b.min.y, z).applyMatrix4(inv)) }; });
    const n = DIES.length * 4; this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); const g = new THREE.BufferGeometry().setAttribute('position', this.pos); this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x0a7872, transparent: true, opacity: 0 })); this.lines.frustumCulled = false; this.lines.visible = false;
  }
  update(on) {
    let mx = 0, i = 0; const v = new THREE.Vector3(); for (const it of this.items) { const d = new THREE.Vector3().subVectors(it.off.position, it.rest); mx = Math.max(mx, d.length()); for (const p of it.pts) { v.copy(p).applyMatrix4(it.o.matrixWorld); this.pos.setXYZ(i++, v.x, v.y, v.z); v.copy(p).add(d).applyMatrix4(it.o.matrixWorld); this.pos.setXYZ(i++, v.x, v.y, v.z); } }
    this.lines.visible = on && mx > .5; this.lines.material.opacity = Math.min(.75, mx / 12); this.pos.needsUpdate = true;
  }
}

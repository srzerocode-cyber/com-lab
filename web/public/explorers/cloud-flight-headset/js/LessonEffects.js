// Pictures for the lessons: the active wireless link, the charging lead in use, and the outgoing voice line. Static, no sound.
import * as THREE from 'three';
export class LessonEffects {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.mats = { lead: new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: .7 }), metal: new THREE.MeshStandardMaterial({ color: 0xc8cdd0, roughness: .35, metalness: 1 }) }; this.sets = {}; this.ways = {};
  }
  #set(name) { const g = this.sets[name] ??= this.group.add(new THREE.Group()).children.at(-1); for (const m of g.children) m.geometry.dispose(); g.clear(); return g; }
  /** A line for the page to draw (shared/flow.js), as far as `upto`. Orange while it is only being set up or not heard. */
  line(name, a, b, { lift = 40, color = '#0a7872', upto = 1 } = {}) { const mid = a.clone().add(b).multiplyScalar(.5); mid.y += lift; const c = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()); this.ways[name] = { color, points: Array.from({ length: 17 }, (_, i) => c.getPoint(i / 16 * upto)) }; }
  lines() { return Object.values(this.ways); }
  clear(name) { delete this.ways[name]; }
  /** Charging lead seated in the headset port: port centre, outward direction, then down to the desk. */
  lead(port, out, wide, desk) {
    const g = this.#set('lead'); if (!port) return; const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wide, out, wide.clone().cross(out))), box = (w, h, d, at, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mats[m]); o.quaternion.copy(q); o.position.copy(port).addScaledVector(out, at); o.castShadow = true; g.add(o); };
    box(8.2, 5, 2.4, 0, 'metal'); box(11.4, 17, 6.4, 10.6, 'lead'); const a = port.clone().addScaledVector(out, 19), b = a.clone().addScaledVector(out, 18), e = new THREE.Vector3(b.x + 34, desk + 2, b.z - 16);
    const c = new THREE.CatmullRomCurve3([a, b, e, e.clone().add(new THREE.Vector3(44, 0, -14)), e.clone().add(new THREE.Vector3(92, 0, 6)), e.clone().add(new THREE.Vector3(150, 0, -30))], false, 'centripetal'), t = new THREE.Mesh(new THREE.TubeGeometry(c, 80, 1.8, 10), this.mats.lead); t.castShadow = true; g.add(t);
  }
  hide() { this.ways = {}; for (const n of Object.keys(this.sets)) this.#set(n); }
}

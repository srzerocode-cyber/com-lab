// The two loose leads. Their ends follow the plugs, so the tubes are rebuilt whenever a plug moves.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, z, -y), WIRES = [0xd8a51c, 0x26282b, 0xc42a20, 0x26282b, 0xd9741a];
export class Leads {
  constructor(nodes, side, home) {
    this.nodes = nodes; this.group = new THREE.Group(); side.group.add(this.group); const mk = (c, id) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: c, roughness: .45 })); m.castShadow = true; m.userData = { component: id, e0: new THREE.Color(0), i0: 1, dynamic: true }; m.frustumCulled = false; this.group.add(m); side.meshes.push(m); return m; };
    this.data = mk(0xc8281c, 'context_data_lead'); this.power = WIRES.map(c => mk(c, 'context_power_lead')); this.port = V(136, 14, 3.6); this.outlet = V(147, -62, 16); this.home = home;
  }
  set visible(v) { this.group.visible = v; } get visible() { return this.group.visible; }
  #tube(mesh, a, da, b, db, r) { const h = Math.max(14, a.distanceTo(b) * .45), c = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(da, h), b.clone().addScaledVector(db, h), b); mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(c, 28, r, 8); }
  update() {
    const dir = n => V(1, 0, 0).applyQuaternion(n.quaternion), back = V(-1, 0, 0); this.#tube(this.data, at(this.nodes.data, 0), dir(this.nodes.data), this.port, back, 1.7);
    this.power.forEach((m, i) => this.#tube(m, at(this.nodes.power, (i - 2) * 3.1), dir(this.nodes.power), this.outlet.clone().add(V(0, (i - 2) * 3.1, 0)), back, 1.1));
    function at(n, y) { return V(15.6, y, 3.6).applyQuaternion(n.quaternion).add(n.position); }
  }
}

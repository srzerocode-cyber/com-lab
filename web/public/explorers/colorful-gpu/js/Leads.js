// The loose leads. Their ends follow the plugs, so the tubes are rebuilt whenever a plug moves.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Loose ends of the wires that are part of each plug model, in the plug's own frame. */
const TAILS = { gpu: { at: [2.2, 5.2].flatMap(z => [0, 1, 2, 3, 4, 5].map(i => V((i - 2.5) * 3 + 22, 46.5, z - 26))), dir: V(.63, .1, -.77), r: 1.15 }, cpu: { at: [.2, 4.4].flatMap(z => [0, 1, 2, 3].map(i => V((i - 1.5) * 4.2 - 18, 42, z - 20))), dir: V(-.65, .4, -.66), r: 1.2 } };
export class Leads {
  constructor(nodes, side) {
    this.nodes = nodes; this.group = new THREE.Group(); side.group.add(this.group); const mk = (n, id, c) => Array.from({ length: n }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: c, roughness: .5 })); m.castShadow = true; m.userData = { component: id, e0: new THREE.Color(0), i0: 1, dynamic: true }; m.frustumCulled = false; this.group.add(m); side.meshes.push(m); return m; });
    this.power = { gpu: mk(12, 'context_power_plug', 0x1b1e20), cpu: mk(8, 'context_cpu_plug', 0x1b1e20) }; this.video = mk(1, 'context_dp_plug', 0x2a2f32)[0]; this.outlet = V(282, 6, -168); this.socket = { dp: V(-262, 33, 31.5), hdmi: V(-294, 33, 31.5) };
  }
  #tube(mesh, a, da, b, db, r, h, n = 22) { const c = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(da, h), b.clone().addScaledVector(db, h), b); mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(c, n, r, 7); }
  update(lead, video) {
    for (const k of ['gpu', 'cpu']) { const on = lead === k, n = this.nodes[k], T = TAILS[k]; this.power[k].forEach((m, i) => { m.visible = on; if (!on) return; const a = T.at[i].clone().add(n.position), o = T.at[i], b = this.outlet.clone().add(V((o.x - T.at[0].x) * .6, 0, (o.z - T.at[0].z) * .6)); this.#tube(m, a, T.dir, b, V(-.1, 1, .1), T.r, 62); }); }
    this.video.visible = !!video; if (!video) return; const n = this.nodes[video.kind], q = n.quaternion; this.video.userData.component = video.kind === 'dp' ? 'context_dp_plug' : 'context_hdmi_plug'; this.#tube(this.video, V(-32.6, 0, 2.75).applyQuaternion(q).add(n.position), V(-1, 0, 0), this.socket[video.kind], V(0, 0, -1), 2.7, 74, 40);
  }
}

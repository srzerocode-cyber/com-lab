// Outer size lines: width, depth and height of the published envelope.
import * as THREE from 'three';
export class Dimensions {
  constructor([w, d, h]) {
    const P = [], line = (a, b, t) => { P.push(...a, ...b); for (const e of [a, b]) P.push(...e.map((v, i) => v - t[i]), ...e.map((v, i) => v + t[i])); }, x = w / 2, z = d / 2, g = 34;
    line([-x, 2, z + g], [x, 2, z + g], [0, 0, 9]); line([-x - g, 2, -z], [-x - g, 2, z], [9, 0, 0]); line([-x - g, 0, z + g], [-x - g, h, z + g], [9, 0, 0]);
    this.group = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)), new THREE.LineBasicMaterial({ color: 0x0a7872, toneMapped: false })); this.group.visible = false;
    this.spots = { w: new THREE.Vector3(0, 2, z + g), d: new THREE.Vector3(-x - g, 2, 0), h: new THREE.Vector3(-x - g, h * .55, z + g) };
  }
}

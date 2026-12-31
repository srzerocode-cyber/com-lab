// Draws the whole kit with one BatchedMesh per material, plus one overlay batch for x-ray ghosts and selection.
// The glTF node tree stays the single source of transforms; this class only mirrors world matrices into the batches.
import * as THREE from 'three';

const V4 = new THREE.Vector4(), C = new THREE.Color();

export const LIT = 'blade_white', GLOW = { time: { value: 0 }, flat: { value: 0 }, power: { value: 1.5 } };
export class BatchScene {
  constructor(model, registry) {
    this.group = new THREE.Group(); this.records = []; this.batches = []; this.registry = registry;
    this.byNode = new Map();
    const perMat = new Map();
    model.scene.traverse(o => {
      if (!o.isMesh) return;
      const path = []; for (let p = o; p; p = p.parent) { const n = model.names.get(p); if (n) path.push(n); }
      const rec = { mesh: o, node: path[0], path, component: registry.resolve(path), visible: true, ghost: false, selected: false };
      this.records.push(rec); (this.byNode.get(path[0]) ?? this.byNode.set(path[0], []).get(path[0])).push(rec);
      const m = perMat.get(o.material.name) ?? { material: o.material, recs: [] }; m.recs.push(rec); perMat.set(o.material.name, m);
    });
    const cache = new Map(), norm = g => { if (!cache.has(g)) cache.set(g, normalise(g)); return cache.get(g); };
    for (const [name, { material, recs }] of perMat) {
      const batch = this.#batch(recs, r => norm(r.mesh.geometry), prepare(material)); batch.name = `batch_${name}`;
      for (const r of recs) { r.batch = batch; r.iid = r._id; batch.setColorAt(r.iid, V4.set(1, 1, 1, name === LIT ? 0 : 1)); }
      batch.castShadow = !/^(edu_|glass_)/.test(name); batch.receiveShadow = true;
      this.batches.push(batch); this.group.add(batch);
    }
    this.overlay = this.#batch(this.records, r => norm(r.mesh.geometry), overlayMaterial()); this.overlay.renderOrder = 5; this.overlay.name = 'overlay';
    for (const r of this.records) { r.oid = r._id; delete r._id; this.overlay.setVisibleAt(r.oid, false); }
    this.group.add(this.overlay);
    for (const g of cache.values()) g.dispose();
    model.scene.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
  #batch(recs, geo, material) {
    const uniq = new Map(); let nv = 0, ni = 0;
    for (const r of recs) { const g = geo(r); if (!uniq.has(g)) { uniq.set(g, -1); nv += g.attributes.position.count; ni += g.index.count; } }
    const b = new THREE.BatchedMesh(recs.length, nv, ni, material); b.frustumCulled = false; b.sortObjects = material.transparent; b.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);   // three.js would keep the first sphere for picking, although the parts move
    for (const g of uniq.keys()) uniq.set(g, b.addGeometry(g));
    for (const r of recs) r._id = b.addInstance(uniq.get(geo(r)));
    return b;
  }
  /** Light of one rotor, 0 to 1. The motor is not involved. */
  setGlow(component, k) { for (const r of this.records) if (r.component === component && r.batch.name === 'batch_' + LIT) r.batch.setColorAt(r.iid, V4.set(1, 1, 1, k)); }
  /** Copies node transforms to the GPU. Call after the node tree was changed. */
  sync(force = false) {
    for (const r of this.records) {
      if (!force && !r.visible && !r.ghost) continue;
      const m = r.mesh.matrixWorld;
      if (r.visible && !r.ghost) r.batch.setMatrixAt(r.iid, m);
      if (r.ghost || r.selected) this.overlay.setMatrixAt(r.oid, m);
    }
  }
  /** state(rec) -> { visible, ghost, selected } */
  applyState(state) {
    for (const r of this.records) {
      Object.assign(r, state(r));
      r.batch.setVisibleAt(r.iid, r.visible && !r.ghost);
      this.overlay.setVisibleAt(r.oid, r.visible && (r.ghost || r.selected));
      this.overlay.setColorAt(r.oid, r.selected ? V4.set(.02, .5, .47, .85) : V4.set(.24, .3, .34, .17));
    }
    this.sync(true);
  }
  /** Nearest hits, one per component, with their points. */
  hits(raycaster, clip) {
    const out = new Map(), hits = []; for (const b of this.batches) { hits.length = 0; b.raycast(raycaster, hits); for (const h of hits) { if (clip && clip.distanceToPoint(h.point) < 0) continue; const r = this.records.find(q => q.batch === b && q.iid === h.batchId); if (!r?.component) continue; const o = out.get(r.component); if (!o || h.distance < o.distance) out.set(r.component, { distance: h.distance, id: r.component, point: h.point }); } } return [...out.values()];
  }
  setClipping(planes) { for (const b of [...this.batches, this.overlay]) { b.material.clippingPlanes = planes; b.material.clipShadows = false; b.material.needsUpdate = true; } }
  bounds(filter, box = new THREE.Box3()) {
    box.makeEmpty(); const tmp = new THREE.Box3(), m = new THREE.Matrix4();
    for (const r of this.records) if (filter(r)) { r.batch.getBoundingBoxAt(r.batch.getGeometryIdAt(r.iid), tmp); box.union(tmp.applyMatrix4(m.copy(r.mesh.matrixWorld))); }
    return box;
  }
  dispose() { for (const b of [...this.batches, this.overlay]) { for (const t of Object.values(b.material)) if (t?.isTexture) t.dispose(); b.material.dispose(); b.dispose(); } }
}
function normalise(g) {
  const n = g.attributes.position.count, out = new THREE.BufferGeometry(), cp = (a, s) => { const f = new Float32Array(n * s); if (a) for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) f[i * s + k] = a.getComponent(i, k); return new THREE.BufferAttribute(f, s); };
  out.setAttribute('position', cp(g.attributes.position, 3)); out.setAttribute('normal', cp(g.attributes.normal, 3)); out.setAttribute('uv', cp(g.attributes.uv, 2));
  out.setIndex(g.index ? new THREE.BufferAttribute(new Uint32Array(g.index.array), 1) : new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); return out;
}
export function prepare(src) {
  const m = src.clone(); m.name = src.name; m.transmission = 0; m.anisotropy = 0;
  for (const k of ['normalMap', 'map', 'roughnessMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = 8;
  if (src.name === LIT) { m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 1; m.onBeforeCompile = s => { s.uniforms.uGlow = GLOW.time; s.uniforms.uFlat = GLOW.flat; s.uniforms.uPower = GLOW.power; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uFlat, uPower;\nvec3 hueTurn(vec3 c, float a) { const vec3 k = vec3(.57735); float q = cos(a); return max(c * q + cross(k, c) * sin(a) + k * dot(k, c) * (1. - q), 0.); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(hueTurn(totalEmissiveRadiance, uGlow), vec3(.10, .62, .95), uFlat) * vColor.a * uPower;'); }; }
  return m;
}
function overlayMaterial() {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6); gl_FragColor = vec4(vColor.rgb, vColor.a * (0.22 + 0.78 * rim));'); };
  return m;
}

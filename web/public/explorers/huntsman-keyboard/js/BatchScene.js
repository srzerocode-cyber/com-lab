// Draws the whole keyboard with one BatchedMesh per material, plus one overlay batch for x-ray ghosts and selection.
// The glTF node tree stays the single source of transforms; this class only mirrors world matrices into the batches.
import * as THREE from 'three';

const LIT = { legend_lit: 1.15, glow_ring: 1.3, led_window: 2.2, lens: .55, housing_clear: .22, indicator_off: 1.6 };
const GLASS = { housing_clear: .22, lens: .5, emitter_clear: .6 };
const V4 = new THREE.Vector4(), C = new THREE.Color();

export class BatchScene {
  constructor(model, registry, plateWidth) {
    this.group = new THREE.Group(); this.records = []; this.batches = []; this.registry = registry;
    this.rgbUniform = { value: 0 }; this.byNode = new Map();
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
      const batch = this.#batch(recs, r => norm(r.mesh.geometry), prepare(material, name, this.rgbUniform)); batch.name = `batch_${name}`;
      for (const r of recs) { r.batch = batch; r.iid = r._id; const lit = LIT[name]; batch.setColorAt(r.iid, lit ? this.#keyColour(r, model, plateWidth, name) : C.set(0xffffff)); }
      batch.castShadow = !(name in GLASS) && !LIT[name]; batch.receiveShadow = !(name in GLASS);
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
    const b = new THREE.BatchedMesh(recs.length, nv, ni, material); b.frustumCulled = false; b.sortObjects = material.transparent;
    for (const g of uniq.keys()) uniq.set(g, b.addGeometry(g));
    for (const r of recs) r._id = b.addInstance(uniq.get(geo(r)));
    return b;
  }
  #keyColour(r, model, w, name) {
    if (name === 'indicator_off') return C.setRGB(0, 0, 0);
    r.mesh.updateWorldMatrix(true, false); const x = r.mesh.getWorldPosition(new THREE.Vector3()).x;
    return C.setHSL(Math.max(0, Math.min(1, (x + w / 2) / w)) * .83, .95, .52);
  }
  setColour(node, colour) { for (const r of this.byNode.get(node) ?? []) r.batch.setColorAt(r.iid, colour); }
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
  pick(raycaster, clip) {
    let best = null; const hits = [];
    for (const b of this.batches) { hits.length = 0; b.raycast(raycaster, hits); for (const h of hits) if ((!best || h.distance < best.distance) && !(clip && clip.distanceToPoint(h.point) < 0)) best = h; }
    if (!best) return null;
    return this.records.find(r => r.batch === best.object && r.iid === best.batchId) ?? null;
  }
  setClipping(planes) { for (const b of [...this.batches, this.overlay]) { b.material.clippingPlanes = planes; b.material.clipShadows = false; b.material.needsUpdate = true; } }
  bounds(filter, box = new THREE.Box3()) {
    box.makeEmpty(); const tmp = new THREE.Box3(), m = new THREE.Matrix4();
    for (const r of this.records) if (filter(r)) { r.batch.getBoundingBoxAt(r.batch.getGeometryIdAt(r.iid), tmp); box.union(tmp.applyMatrix4(m.copy(r.mesh.matrixWorld))); }
    return box;
  }
  dispose() { for (const b of [...this.batches, this.overlay]) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) b.material[k]?.dispose(); b.material.dispose(); b.dispose(); } }
}
function normalise(g) {
  const n = g.attributes.position.count, out = new THREE.BufferGeometry(), cp = (a, s) => { const f = new Float32Array(n * s); if (a) for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) f[i * s + k] = a.getComponent(i, k); return new THREE.BufferAttribute(f, s); };
  out.setAttribute('position', cp(g.attributes.position, 3)); out.setAttribute('normal', cp(g.attributes.normal, 3)); out.setAttribute('uv', cp(g.attributes.uv, 2));
  out.setIndex(g.index ? new THREE.BufferAttribute(new Uint32Array(g.index.array), 1) : new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); return out;
}
export function prepare(src, name, rgb, instanced = true) {
  const m = src.clone(); m.name = name; m.transmission = 0; m.anisotropy = 0; m.emissiveIntensity = 1;
  if (name === 'housing_clear') m.roughness = .32; if (name === 'glow_ring') m.color.setScalar(.22);
  if (name in GLASS) { m.transparent = true; m.opacity = GLASS[name]; m.depthWrite = false; }
  for (const k of ['normalMap', 'map', 'roughnessMap']) if (m[k]) m[k].anisotropy = 4;
  if (LIT[name] && instanced) {
    m.emissive.set(0xffffff); m.emissiveIntensity = LIT[name];
    m.onBeforeCompile = s => {                          // per-instance colour drives emission only, so legends stay readable with RGB off
      s.uniforms.uRgb = rgb;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRgb;').replace('#include <color_fragment>', '')
        .replace('#include <emissivemap_fragment>', name === 'indicator_off' ? 'totalEmissiveRadiance *= vColor.rgb;' : 'totalEmissiveRadiance *= vColor.rgb * uRgb;');
    };
    m.customProgramCacheKey = () => 'lit_' + (name === 'indicator_off');
  }
  return m;
}
function overlayMaterial() {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.6); gl_FragColor = vec4(vColor.rgb, vColor.a * (0.22 + 0.78 * rim));'); };
  return m;
}
